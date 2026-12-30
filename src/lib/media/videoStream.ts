import { bindNativeTrailer } from "@/lib/media/nativeTrailer";

/** One owner for a video's media source, listeners, and HLS worker. */
export interface VideoStream {
  dispose(): void;
  suspend(): void;
  resume(): void;
}

interface StreamOptions {
  maxHeight?: number;
  initiallySuspended?: boolean;
  preferHighQuality?: boolean;
}

export function attachVideoStream(
  video: HTMLVideoElement,
  source: string,
  onReady: () => void,
  onFatal: () => void,
  { maxHeight, initiallySuspended = false, preferHighQuality = false }: StreamOptions = {},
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
  video.addEventListener("canplay", loaded);
  const nativeError = () => { if (!hls) failed(); };
  video.addEventListener("error", nativeError);
  let unbindNative: (() => void) | undefined;

  const attachNative = () => {
    const isMp4 = /\.mp4(\?|$)/i.test(source);
    if (isMp4 || video.canPlayType("application/vnd.apple.mpegurl")) {
      video.preload = suspended ? "metadata" : "auto";
      video.playsInline = true;
      unbindNative = bindNativeTrailer(video, source);

    } else {
      failed();
    }
  };

  if (/\.mp4(\?|$)/i.test(source)) {
    attachNative();
    // A prebuffered element can already have a decoded frame before listeners attach.
    queueMicrotask(loaded);
    return {
      dispose() {
        if (disposed) return;
        disposed = true;
        video.removeEventListener("loadeddata", loaded);
        video.removeEventListener("canplay", loaded);
        video.removeEventListener("error", nativeError);
        unbindNative?.();
      },
      suspend() {
        suspended = true;
        video.pause();
      },
      resume() {
        if (disposed || terminal) return;
        suspended = false;
        video.preload = "auto";
        if (!video.getAttribute("src")) {
          unbindNative?.();
          attachNative();
        } else if (video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) {
          if (!ready) {
            ready = true;
            onReady();
          }
        }
      },
    };
  }

  void import("hls.js").then(({ default: Hls }) => {
    if (disposed) return;
    if (!Hls.isSupported()) {
      attachNative();
      return;
    }

    const navConnection =
      typeof navigator !== "undefined"
        ? (navigator as Navigator & { connection?: { saveData?: boolean } }).connection
        : undefined;
    const saveData = Boolean(navConnection?.saveData);
    const isDesktopViewport =
      typeof window !== "undefined" && window.innerWidth >= 1024;
    const prioritizeDesktopHd = preferHighQuality && isDesktopViewport && !saveData;

    const player = new Hls({
      autoStartLoad: false,
      startLevel: prioritizeDesktopHd ? -1 : 0,
      capLevelToPlayerSize: maxHeight === undefined && !prioritizeDesktopHd,
      capLevelOnFPSDrop: true,
      abrEwmaDefaultEstimate: prioritizeDesktopHd ? 8_000_000 : undefined,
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
      } else if (prioritizeDesktopHd && levels.length > 0) {
        // Select highest available rendition by resolution first, then bitrate
        let bestLevel = 0;
        let bestPixels = -1;
        let bestBitrate = -1;
        levels.forEach((level, idx) => {
          const pixels = (level.width || 0) * (level.height || 0);
          const bitrate = level.bitrate || 0;
          if (
            pixels > bestPixels ||
            (pixels === bestPixels && bitrate > bestBitrate)
          ) {
            bestPixels = pixels;
            bestBitrate = bitrate;
            bestLevel = idx;
          }
        });
        // Start at max rendition while preserving ABR fallback during buffering
        player.startLevel = bestLevel;
        player.loadLevel = bestLevel;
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
      video.removeEventListener("canplay", loaded);
      video.removeEventListener("error", nativeError);
      hls?.destroy();
      if (unbindNative) unbindNative();
      else {
        video.pause();
        video.removeAttribute("src");
        video.load();
      }
    },
  };
}
