import { bindNativeTrailer } from "@/lib/media/nativeTrailer";
import { getTrailerSource, isFeaturedTrailerPath } from "@/lib/media/trailers";

let pending: {
  path: string;
  video: HTMLVideoElement;
  dispose: () => void;
  expires: ReturnType<typeof setTimeout>;
} | undefined;

function clearWarmup() {
  if (!pending) return;
  clearTimeout(pending.expires);
  pending.dispose();
  pending = undefined;
}

export function warmTheatreTrailer(path: string | null) {
  if (!path || !isFeaturedTrailerPath(path) || !getTrailerSource(path)) return;
  if (pending?.path === path) return;
  clearWarmup();

  const video = document.createElement("video");
  video.preload = "auto";
  video.playsInline = true;
  const dispose = bindNativeTrailer(video, path);
  pending = { path, video, dispose, expires: setTimeout(clearWarmup, 20_000) };
}

export function takeTheatreTrailer(path: string | null) {
  if (!pending) return null;
  if (pending.path !== path || pending.video.error) {
    clearWarmup();
    return null;
  }

  const video = pending.video;
  clearTimeout(pending.expires);
  pending = undefined;
  return video;
}
