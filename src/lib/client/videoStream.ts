/** One owner for a video's media source, listeners, and HLS worker. */
export interface VideoStream {
  dispose(): void;
  suspend(): void;
  resume(): void;
}

interface StreamOptions {
  maxHeight?: number;
  initiallySuspended?: boolean;
}

export function attachVideoStream(
  video: HTMLVideoElement,
  source: string,
  onReady: () => void,
  onFatal: () => void,
  { maxHeight, initiallySuspended = false }: StreamOptions = {},
): VideoStream {
  let disposed = false;
  let ready = false;
  let suspended = initiallySuspended;
  let terminal = false;
  let hasManifest = false;
  let networkRecoveries = 0;
  let mediaRecoveries = 0;
  let hls: import("hls.js").default | undefined;

  const loaded = () => {
    if (!disposed && !suspended && !ready && video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) {
      ready = true;
      onReady();
    }
  };

  const failed = () => {
    if (disposed || terminal) return;
    terminal = true;
    hls?.stopLoad();
    onFatal();
  };

  video.addEventListener("loadeddata", loaded);
  const nativeError = () => { if (!hls) failed(); };
  video.addEventListener("error", nativeError);

  const attachNative = () => {
    if (video.canPlayType("application/vnd.apple.mpegurl")) {
      video.preload = suspended ? "metadata" : "auto";
      video.src = source;
      video.load();
    } else {
      failed();
    }
  };

  void import("hls.js").then(({ default: Hls }) => {
    if (disposed) return;
    if (!Hls.isSupported()) {
      attachNative();
      return;
    }

    const player = new Hls({
      autoStartLoad: false,
      startLevel: 0,
      capLevelToPlayerSize: maxHeight === undefined,
      capLevelOnFPSDrop: true,
      enableWorker: true,
      maxBufferLength: 22,
      maxMaxBufferLength: 40,
      backBufferLength: 8,
      maxBufferSize: 24 * 1024 * 1024,
    });
    hls = player;
    player.on(Hls.Events.MANIFEST_PARSED, (_event, { levels }) => {
      hasManifest = true;
      if (maxHeight !== undefined) {
        const cap = levels.findLastIndex((level) => level.height <= maxHeight);
        if (cap >= 0) player.autoLevelCapping = cap;
      }
      if (!suspended) player.startLoad();
    });
    player.on(Hls.Events.FRAG_BUFFERED, () => {
      networkRecoveries = 0;
    });
    player.on(Hls.Events.ERROR, (_event, data) => {
      if (disposed || suspended || terminal || !data.fatal) return;
      if (data.type === Hls.ErrorTypes.NETWORK_ERROR && networkRecoveries < 2) {
        networkRecoveries++;
        if (hasManifest) player.startLoad();
        else player.loadSource(source);
      } else if (data.type === Hls.ErrorTypes.MEDIA_ERROR && mediaRecoveries < 1) {
        mediaRecoveries++;
        player.recoverMediaError();
      } else {
        failed();
      }
    });
    player.loadSource(source);
    player.attachMedia(video);
  }).catch(() => {
    if (!disposed) attachNative();
  });

  return {
    suspend() {
      if (suspended) return;
      suspended = true;
      hls?.stopLoad();
      video.pause();
    },
    resume() {
      if (!suspended || disposed || terminal) return;
      suspended = false;
      if (hasManifest) hls?.startLoad();
      loaded();
    },
    dispose() {
      disposed = true;
      video.removeEventListener("loadeddata", loaded);
      video.removeEventListener("error", nativeError);
      hls?.destroy();
      video.pause();
      video.removeAttribute("src");
      video.load();
    },
  };
}
