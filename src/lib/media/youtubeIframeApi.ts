export interface YouTubePlayer {
  playVideo(): void;
  pauseVideo(): void;
  mute(): void;
  unMute(): void;
  setVolume(volume: number): void;
  destroy(): void;
}

interface PlayerEvent {
  target: YouTubePlayer;
}

interface YouTubeApi {
  Player: new (frame: HTMLIFrameElement, options: {
    events: {
      onReady(event: PlayerEvent): void;
      onError(event: PlayerEvent & { data: number }): void;
      onStateChange?(event: PlayerEvent & { data: number }): void;
      onAutoplayBlocked(event: PlayerEvent): void;
    };
  }) => YouTubePlayer;
}

let request: Promise<YouTubeApi> | undefined;

export function loadYouTubeIframeApi() {
  const host = window as Window & {
    YT?: YouTubeApi;
    onYouTubeIframeAPIReady?: () => void;
  };
  if (host.YT?.Player) return Promise.resolve(host.YT);
  if (request) return request;

  const url = "https://www.youtube.com/iframe_api";
  request = new Promise<YouTubeApi>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>('script[src="' + url + '"]');
    const script = existing ?? document.createElement("script");
    const previous = host.onYouTubeIframeAPIReady;

    const cleanup = () => {
      window.clearTimeout(timeout);
      script.removeEventListener("error", fail);
      if (host.onYouTubeIframeAPIReady === ready) host.onYouTubeIframeAPIReady = previous;
    };
    const fail = () => {
      cleanup();
      if (!existing) script.remove();
      reject(new Error("YouTube player API could not load."));
    };
    const ready = () => {
      if (host.YT?.Player) {
        cleanup();
        resolve(host.YT);
      }
      previous?.();
    };

    const timeout = window.setTimeout(fail, 12_000);
    host.onYouTubeIframeAPIReady = ready;
    script.addEventListener("error", fail, { once: true });
    if (!existing) {
      script.src = url;
      script.async = true;
      document.head.appendChild(script);
    }
  }).catch(error => {
    request = undefined;
    throw error;
  });
  return request;
}
