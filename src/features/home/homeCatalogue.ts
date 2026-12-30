export interface HomeMovieItem {
  id: string;
  title: string;
  posterSrc: string;
  backdropSrc: string;
  genre: string;
  language: string;
  region?: "india" | "global";
  availability?: "screening" | "upcoming";
  featuredIndex?: number;
  trailerPath?: string | null;
}

const HISTORY_STORAGE_KEY = "cineverse_discovery_history_v1";

export interface DiscoveryHistory {
  lastExploredId: string | null;
  recentIds: string[];
  preferredGenres: string[];
}

const EMPTY_HISTORY: DiscoveryHistory = {
  lastExploredId: null,
  recentIds: [],
  preferredGenres: [],
};

export function loadDiscoveryHistory(): DiscoveryHistory {
  if (typeof window === "undefined") return EMPTY_HISTORY;
  try {
    const raw = window.localStorage.getItem(HISTORY_STORAGE_KEY);
    if (!raw) return EMPTY_HISTORY;
    const parsed = JSON.parse(raw) as Partial<DiscoveryHistory>;
    return {
      lastExploredId:
        typeof parsed.lastExploredId === "string" ? parsed.lastExploredId : null,
      recentIds: Array.isArray(parsed.recentIds)
        ? parsed.recentIds.filter((v): v is string => typeof v === "string")
        : [],
      preferredGenres: Array.isArray(parsed.preferredGenres)
        ? parsed.preferredGenres.filter((v): v is string => typeof v === "string")
        : [],
    };
  } catch {
    return EMPTY_HISTORY;
  }
}

export function recordExploredMovie(item: HomeMovieItem): DiscoveryHistory {
  const prev = loadDiscoveryHistory();
  const nextRecent = [item.id, ...prev.recentIds.filter((id) => id !== item.id)].slice(
    0,
    12
  );
  const nextGenres = [
    ...item.genre.split("·").map((g) => g.trim()),
    ...prev.preferredGenres,
  ]
    .filter(Boolean)
    .filter((value, idx, arr) => arr.indexOf(value) === idx)
    .slice(0, 6);

  const next: DiscoveryHistory = {
    lastExploredId: item.id,
    recentIds: nextRecent,
    preferredGenres: nextGenres,
  };

  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage quota or private-mode errors
    }
  }
  return next;
}
