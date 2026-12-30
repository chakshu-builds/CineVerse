import { getTrailerSource, isFeaturedTrailerPath } from "@/lib/media/trailers";

export function bindNativeTrailer(video: HTMLVideoElement, path: string) {
  const source = getTrailerSource(path);
  let disposed = false;
  if (source) {
    if (isFeaturedTrailerPath(path)) video.crossOrigin = "anonymous";
    if (video.getAttribute("src") !== source) video.src = source;
  } else {
    queueMicrotask(() => {
      if (!disposed) video.dispatchEvent(new Event("error"));
    });
  }

  return () => {
    disposed = true;
    video.pause();
    if (source && video.getAttribute("src") === source) {
      video.removeAttribute("src");
      video.load();
    }
  };
}
