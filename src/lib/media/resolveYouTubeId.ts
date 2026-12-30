import type { CatalogueMovie } from "@/features/movies/catalogue";

export function resolveYouTubeId(movie: CatalogueMovie | null) {
  const valid = (key?: string) => /^[A-Za-z0-9_-]{11}$/.test(key ?? "");
  const primary = movie?.trailer;
  if (primary && (primary.sourceType === "youtube" || primary.provider.toLowerCase() === "youtube")) {
    if (valid(primary.videoKey)) return primary.videoKey;
    if (valid(primary.videoId)) return primary.videoId;
  }
  return movie?.trailers.find(trailer =>
    trailer.site.toLowerCase() === "youtube" &&
    trailer.type.toLowerCase() === "trailer" && valid(trailer.key)
  )?.key ?? null;
}
