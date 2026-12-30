import paths from "@/config/trailerAssets.json";
import { parseVideoCdn } from "@/config/videoCdn.mjs";

const cdn = parseVideoCdn(process.env.NEXT_PUBLIC_VIDEO_CDN_URL);
const featuredPaths = new Set<string>(Object.values(paths));

export function getTrailerPath(movieId?: string | null, alternate?: string | null) {
  if (movieId === "king" || movieId === "ramayana") return paths[movieId];
  if (movieId === "doomsday" || movieId === "avengers-doomsday") return paths.doomsday;
  return alternate || null;
}

export function isFeaturedTrailerPath(path: string) {
  return featuredPaths.has(path);
}

export function getTrailerSource(path: string): string | null {
  if (!isFeaturedTrailerPath(path)) return path;
  return cdn ? new URL(path.slice(1), cdn).href : null;
}
