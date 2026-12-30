import catalogueData from "./catalogue.json";

export type MovieCategory = "hollywood" | "bollywood" | "south-indian" | "upcoming";

export interface CatalogueCastMember {
  tmdbPersonId: number;
  name: string;
  character: string | null;
  profileImage: string | null;
}

export interface CatalogueTrailer {
  name: string;
  site: string;
  key: string;
  type: string;
  official: boolean;
}

export interface CataloguePrimaryTrailer {
  videoId: string;
  videoKey: string;
  title: string;
  provider: string;
  official: boolean;
  language: string | null;
  publishedAt: string | null;
  videoType: string;
  embedUrl: string;
  thumbnailUrl: string;
  sourceType: "youtube" | "local-hls" | "local-mp4";
}

export interface CatalogueMovie {
  tmdbId: number;
  localId: string | null;
  slug: string;
  category: MovieCategory;
  /** Explicit flag; TMDB availability never implies booking availability. */
  bookable: boolean;
  title: string;
  originalTitle: string | null;
  releaseDate: string | null;
  runtime: number | null;
  genres: string[];
  languages: string[];
  originalLanguage: string | null;
  overview: string | null;
  rating: number | null;
  voteCount: number;
  popularity: number;
  certification: string | null;
  director: string | null;
  cast: CatalogueCastMember[];
  trailers: CatalogueTrailer[];
  trailer?: CataloguePrimaryTrailer | null;
  localTrailerSrc?: string | null;
  poster: string | null;
  backdrop: string | null;
  logo: string | null;
}

export interface MovieCataloguePayload {
  source: string;
  attribution: string;
  importedAt: string;
  totalMovies: number;
  movies: CatalogueMovie[];
}

export const MOVIE_CATALOGUE = catalogueData as MovieCataloguePayload;

export const TMDB_ATTRIBUTION = MOVIE_CATALOGUE.attribution;

export function getMoviesCatalogue(): CatalogueMovie[] {
  return MOVIE_CATALOGUE.movies;
}

export function getMoviesSection(limit = 20): CatalogueMovie[] {
  return MOVIE_CATALOGUE.movies
    .filter((m) => m.category === "hollywood" && Boolean(m.poster))
    .slice(0, limit);
}

export function getTrendingSection(limit = 10): CatalogueMovie[] {
  return [...MOVIE_CATALOGUE.movies]
    .filter((m) => Boolean(m.poster))
    .sort((a, b) => b.popularity - a.popularity)
    .slice(0, limit);
}

export function getYouMightLikeSection(
  preferredGenres: string[] = [],
  excludeIds: string[] = [],
  limit = 8
): CatalogueMovie[] {
  const excluded = new Set(excludeIds);
  const candidates = MOVIE_CATALOGUE.movies.filter(
    (m) => Boolean(m.backdrop) && !excluded.has(m.slug) && !excluded.has(m.localId ?? "")
  );

  if (preferredGenres.length === 0) {
    return candidates
      .sort((a, b) => b.popularity - a.popularity)
      .slice(0, limit);
  }

  return candidates
    .map((movie) => ({
      movie,
      score: movie.genres.reduce(
        (sum, g) => sum + (preferredGenres.includes(g) ? 1 : 0),
        0
      ),
    }))
    .sort((a, b) => b.score - a.score || b.movie.popularity - a.movie.popularity)
    .map((entry) => entry.movie)
    .slice(0, limit);
}

export function getPopularInIndiaSection(limit = 20): CatalogueMovie[] {
  return MOVIE_CATALOGUE.movies
    .filter(
      (m) =>
        (m.category === "bollywood" || m.category === "south-indian") &&
        Boolean(m.poster)
    )
    .sort((a, b) => b.popularity - a.popularity)
    .slice(0, limit);
}

export function getComingSoonSection(limit = 6): CatalogueMovie[] {
  const todayIso = new Date().toISOString().slice(0, 10);
  return MOVIE_CATALOGUE.movies
    .filter(
      (m) =>
        Boolean(m.poster) &&
        Boolean(m.releaseDate) &&
        (m.releaseDate as string) > todayIso
    )
    .sort((a, b) =>
      (a.releaseDate ?? "").localeCompare(b.releaseDate ?? "")
    )
    .slice(0, limit);
}

export function searchCatalogue(
  query: string,
  category?: MovieCategory | "all"
): CatalogueMovie[] {
  const q = query.trim().toLowerCase();
  return MOVIE_CATALOGUE.movies.filter((movie) => {
    if (category && category !== "all" && movie.category !== category) {
      return false;
    }
    if (!q) return true;
    return (
      movie.title.toLowerCase().includes(q) ||
      (movie.originalTitle?.toLowerCase().includes(q) ?? false) ||
      movie.genres.some((g) => g.toLowerCase().includes(q)) ||
      movie.languages.some((l) => l.toLowerCase().includes(q)) ||
      (movie.director?.toLowerCase().includes(q) ?? false) ||
      movie.cast.some((c) => c.name.toLowerCase().includes(q))
    );
  });
}

let moviesById: Map<string, CatalogueMovie> | undefined;

export function getMovieBySlugOrId(idOrSlug: string): CatalogueMovie | null {
  if (!moviesById) {
    moviesById = new Map();
    for (const movie of MOVIE_CATALOGUE.movies) {
      for (const key of [movie.slug, movie.localId]) {
        const normalized = key?.toLowerCase();
        if (normalized && !moviesById.has(normalized)) moviesById.set(normalized, movie);
      }
    }
  }
  return moviesById.get(idOrSlug.trim().toLowerCase()) ?? null;
}
