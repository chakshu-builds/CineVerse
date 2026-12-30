import {
  getMovieBySlugOrId,
  getMoviesCatalogue,
  type CatalogueMovie,
} from "@/features/movies/catalogue";
import {
  generateNextSevenIstDates,
  getIstNowParts,
  isScreeningExpired,
  type ShowtimeScreening,
} from "@/features/showtimes/showtimeUtils";
import {
  AUDITORIUM_CATALOG,
  GRAND_PRICING_PAISE,
  IMAX_PRICING_PAISE,
} from "./auditoriumsService";
import { getScreeningSeatInventory } from "./seatInventoryService";

const TURNAROUND_MINUTES = 20;

const FEATURED_SLOTS = [
  { id: "doomsday", defaultRuntime: 152, language: "English" },
  { id: "ramayana", defaultRuntime: 180, language: "Hindi" },
  { id: "king", defaultRuntime: 145, language: "Hindi" },
];

const GRAND_TEMPLATE_TIMES = ["10:00", "13:15", "16:30", "19:45", "22:45"];
const IMAX_TEMPLATE_TIMES = ["10:30", "14:00", "17:30", "21:00"];

function formatMinutes(totalMinutes: number): string {
  const clamped = ((totalMinutes % 1440) + 1440) % 1440;
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

function parseMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  return (Number.isFinite(h) ? h : 0) * 60 + (Number.isFinite(m) ? m : 0);
}

function intervalsOverlapWithTurnaround(
  startA: number,
  endA: number,
  startB: number,
  endB: number,
  turnaround: number
): boolean {
  return startA < endB + turnaround && startB < endA + turnaround;
}

function hashString(input: string): number {
  let h = 0;
  for (let i = 0; i < input.length; i++) {
    h = (h * 33 + input.charCodeAt(i)) >>> 0;
  }
  return h;
}

function buildDailyAuditoriumSchedule(
  movie: CatalogueMovie,
  auditoriumId: "cineverse-grand" | "cineverse-imax-demo",
  dateIso: string,
  nowParts: { isoDate: string; minutesSinceMidnight: number }
): ShowtimeScreening[] {
  const aud = AUDITORIUM_CATALOG[auditoriumId];
  const runtime = Math.max(95, (movie as { runtimeMinutes?: number }).runtimeMinutes || 145);
  const language = movie.originalLanguage || "English";
  const format = auditoriumId === "cineverse-imax-demo" ? "IMAX / Laser" : "2D · Dolby Atmos";
  const pricing =
    auditoriumId === "cineverse-imax-demo" ? IMAX_PRICING_PAISE : GRAND_PRICING_PAISE;
  const minPrice = Math.min(...Object.values(pricing));

  const templateTimes =
    auditoriumId === "cineverse-imax-demo"
      ? IMAX_TEMPLATE_TIMES
      : GRAND_TEMPLATE_TIMES;

  // Deterministic offset per movie+date so schedules feel distinct yet non-overlapping
  const seed = hashString(`${movie.tmdbId}|${auditoriumId}|${dateIso}`);
  const offsetMins = (seed % 3) * 15;

  const occupied: Array<{ start: number; end: number }> = [];
  const results: ShowtimeScreening[] = [];

  for (const baseTime of templateTimes) {
    const startMin = parseMinutes(baseTime) + offsetMins;
    const endMin = startMin + runtime;
    if (endMin >= 24 * 60 + 30) continue;

    const conflict = occupied.some((slot) =>
      intervalsOverlapWithTurnaround(
        startMin,
        endMin,
        slot.start,
        slot.end,
        TURNAROUND_MINUTES
      )
    );
    if (conflict) continue;

    const showtime = formatMinutes(startMin);
    const endTime = formatMinutes(endMin);

    if (isScreeningExpired(dateIso, showtime, nowParts)) {
      occupied.push({ start: startMin, end: endMin });
      continue;
    }

    occupied.push({ start: startMin, end: endMin });

    const movieKey = movie.localId || movie.slug || String(movie.tmdbId);
    const screeningId = `scr_${aud.slug}_${movieKey}_${dateIso}_${showtime.replace(":", "")}`;
    const inv = getScreeningSeatInventory(screeningId, aud.id);
    const unavailableCount = new Set([...inv.bookedSeatIds, ...inv.heldSeatIds]).size;

    results.push({
      id: screeningId,
      movieId: movieKey,
      auditoriumId: aud.id,
      auditoriumName: aud.name,
      chain: aud.chain,
      experience: aud.experience,
      totalSeats: aud.totalSeats,
      availableSeats: Math.max(0, aud.totalSeats - unavailableCount),
      screeningDate: dateIso,
      showtime,
      endTime,
      language,
      format,
      isDemo: true,
      startingPricePaise: minPrice,
    });
  }

  return results;
}

export function getScreeningsForMovie(
  movieOrId: CatalogueMovie | string,
  options?: { date?: string; includePastToday?: boolean }
): ShowtimeScreening[] {
  const movie =
    typeof movieOrId === "string"
      ? getMovieBySlugOrId(movieOrId) ??
        getMoviesCatalogue().find((m) => m.localId === movieOrId)
      : movieOrId;

  if (!movie) return [];

  const dates = generateNextSevenIstDates();
  const targetDates = options?.date
    ? dates.filter((d) => d.iso === options.date)
    : dates;
  const nowParts = getIstNowParts();

  const all: ShowtimeScreening[] = [];
  for (const d of targetDates) {
    all.push(
      ...buildDailyAuditoriumSchedule(movie, "cineverse-grand", d.iso, nowParts),
      ...buildDailyAuditoriumSchedule(movie, "cineverse-imax-demo", d.iso, nowParts)
    );
  }

  return all.sort((a, b) => {
    if (a.screeningDate !== b.screeningDate) {
      return a.screeningDate.localeCompare(b.screeningDate);
    }
    return a.showtime.localeCompare(b.showtime);
  });
}

export function getAvailableFormatsForMovie(movie: CatalogueMovie): {
  formats: string[];
  hasActiveScreenings: boolean;
} {
  const isUpcoming =
    (movie as { releaseStatus?: string }).releaseStatus === "upcoming" ||
    Boolean(movie.releaseDate && movie.releaseDate > getIstNowParts().isoDate);
  if (isUpcoming && !FEATURED_SLOTS.some((f) => f.id === movie.localId)) {
    return { formats: ["2D", "IMAX / Laser"], hasActiveScreenings: true };
  }
  return {
    formats: ["2D", "Dolby Atmos", "IMAX / Laser"],
    hasActiveScreenings: true,
  };
}
