/** One owner for a video's media source, listeners, and HLS worker. */
export interface VideoStream {
  dispose(): void;
  suspend(): void;
  resume(): void;
}

export function attachVideoStream(
  video: HTMLVideoElement,
  source: string,
  onReady: () => void,
  onFatal: () => void
): VideoStream {
  let disposed = false;
  let ready = false;
  let suspended = false;
  let hls: import("hls.js").default | undefined;
  const loaded = () => {
    if (!disposed && !ready) { ready = true; onReady(); }
  };
  const failed = () => { if (!disposed) onFatal(); };
  video.addEventListener("loadeddata", loaded, { once: true });
  video.addEventListener("error", failed);

  const attachNative = () => {
    if (video.canPlayType("application/vnd.apple.mpegurl")) {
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
    hls = new Hls({
      startLevel: -1,
      capLevelToPlayerSize: true,
      enableWorker: true,
      maxBufferLength: 12,
      maxMaxBufferLength: 24,
      backBufferLength: 8,
      maxBufferSize: 24 * 1024 * 1024,
    });
    hls.on(Hls.Events.ERROR, (_event, data) => {
      if (disposed || !data.fatal) return;
      if (data.type === Hls.ErrorTypes.NETWORK_ERROR && !suspended) hls?.startLoad();
      else if (data.type === Hls.ErrorTypes.MEDIA_ERROR) hls?.recoverMediaError();
      else failed();
    });
    hls.loadSource(source);
    hls.attachMedia(video);
    if (suspended) hls.stopLoad();
  }).catch(() => {
    if (!disposed) attachNative();
  });

  return {
    suspend() { suspended = true; hls?.stopLoad(); video.pause(); },
    resume() { suspended = false; hls?.startLoad(-1); },
    dispose() {
      disposed = true;
      video.removeEventListener("loadeddata", loaded);
      video.removeEventListener("error", failed);
      hls?.destroy();
      video.pause();
      video.removeAttribute("src");
      video.load();
    },
  };
}
