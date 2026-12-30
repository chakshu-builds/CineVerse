export type ShowtimeCategory = "Morning" | "Afternoon" | "Evening" | "Night";
export type PriceRangeKey = "all" | "under-400" | "400-800" | "800-plus";

export interface ShowtimeScreening {
  id: string;
  movieId: string;
  auditoriumId: string;
  auditoriumName: string;
  chain: string;
  experience: string;
  totalSeats: number;
  availableSeats: number;
  screeningDate: string; // YYYY-MM-DD
  showtime: string; // HH:mm
  endTime: string; // HH:mm
  language: string;
  format: string;
  isDemo: boolean;
  startingPricePaise: number | null;
}

export interface CinemaGroup {
  auditoriumId: string;
  auditoriumName: string;
  chain: string;
  experience: string;
  formats: string[];
  screenings: ShowtimeScreening[];
}

export interface DateOption {
  iso: string; // YYYY-MM-DD in Asia/Kolkata
  dayAbbr: string;
  dayNum: string;
  monthShort: string;
  monthLabel: string;
  isToday: boolean;
}

const IST_TIMEZONE = "Asia/Kolkata";

export function getIstNowParts(date = new Date()): {
  isoDate: string;
  minutesSinceMidnight: number;
} {
  const formatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: IST_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
  const parts = formatter.formatToParts(date);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "00";
  const year = get("year");
  const month = get("month");
  const day = get("day");
  const hour = Number(get("hour")) % 24;
  const minute = Number(get("minute"));
  return {
    isoDate: `${year}-${month}-${day}`,
    minutesSinceMidnight: hour * 60 + minute,
  };
}

export function generateNextSevenIstDates(): DateOption[] {
  const { isoDate: todayIso } = getIstNowParts();
  const [y, m, d] = todayIso.split("-").map(Number);
  const baseUtc = Date.UTC(y, m - 1, d, 6, 0, 0);

  return Array.from({ length: 7 }, (_, offset) => {
    const dt = new Date(baseUtc + offset * 86_400_000);
    const iso = new Intl.DateTimeFormat("en-CA", {
      timeZone: IST_TIMEZONE,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(dt);
    const dayAbbr = new Intl.DateTimeFormat("en-US", {
      timeZone: IST_TIMEZONE,
      weekday: "short",
    }).format(dt);
    const dayNum = new Intl.DateTimeFormat("en-US", {
      timeZone: IST_TIMEZONE,
      day: "2-digit",
    }).format(dt);
    const monthShort = new Intl.DateTimeFormat("en-US", {
      timeZone: IST_TIMEZONE,
      month: "short",
    })
      .format(dt)
      .toUpperCase();
    const monthLabel = new Intl.DateTimeFormat("en-US", {
      timeZone: IST_TIMEZONE,
      month: "short",
      year: "numeric",
    })
      .format(dt)
      .toUpperCase();

    return {
      iso,
      dayAbbr,
      dayNum,
      monthShort,
      monthLabel,
      isToday: offset === 0,
    };
  });
}

export function parseShowtimeMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return 0;
  return h * 60 + m;
}

export function formatTime12h(hhmm: string): string {
  const [hRaw, mRaw] = hhmm.split(":").map(Number);
  if (!Number.isFinite(hRaw) || !Number.isFinite(mRaw)) return hhmm;
  const period = hRaw >= 12 ? "PM" : "AM";
  const h12 = hRaw % 12 === 0 ? 12 : hRaw % 12;
  return `${h12}:${String(mRaw).padStart(2, "0")} ${period}`;
}

export function formatShortDateLabel(isoDate: string): string {
  const [y, m, d] = isoDate.split("-").map(Number);
  if (!y || !m || !d) return isoDate;
  const dt = new Date(Date.UTC(y, m - 1, d, 6, 0, 0));
  return new Intl.DateTimeFormat("en-IN", {
    timeZone: IST_TIMEZONE,
    weekday: "short",
    day: "numeric",
    month: "short",
  }).format(dt);
}

export function getShowtimeCategory(hhmm: string): ShowtimeCategory {
  const minutes = parseShowtimeMinutes(hhmm);
  const hour = Math.floor(minutes / 60);
  if (hour < 12) return "Morning";
  if (hour < 17) return "Afternoon";
  if (hour < 21) return "Evening";
  return "Night";
}

export function isScreeningExpired(
  screeningDate: string,
  showtime: string,
  nowParts = getIstNowParts()
): boolean {
  if (screeningDate < nowParts.isoDate) return true;
  if (screeningDate > nowParts.isoDate) return false;
  return parseShowtimeMinutes(showtime) <= nowParts.minutesSinceMidnight;
}

export function extractStartingPricePaise(pricingJson: unknown): number | null {
  if (!pricingJson || typeof pricingJson !== "object") return null;
  const values = Object.values(pricingJson as Record<string, unknown>)
    .map((v) => (typeof v === "number" && Number.isFinite(v) && v > 0 ? v : null))
    .filter((v): v is number => v !== null);
  if (values.length === 0) return null;
  return Math.min(...values);
}

export function formatRupees(paise: number | null): string | null {
  if (paise === null || !Number.isFinite(paise) || paise <= 0) return null;
  const rupees = Math.round(paise / 100);
  return `₹${rupees.toLocaleString("en-IN")}`;
}

export function matchesPriceRange(
  pricePaise: number | null,
  range: PriceRangeKey
): boolean {
  if (range === "all") return true;
  if (pricePaise === null) return false;
  const rupees = pricePaise / 100;
  if (range === "under-400") return rupees < 400;
  if (range === "400-800") return rupees >= 400 && rupees <= 800;
  return rupees > 800;
}

export function groupScreeningsByCinema(
  screenings: ShowtimeScreening[]
): CinemaGroup[] {
  const map = new Map<string, CinemaGroup>();
  for (const screening of screenings) {
    const existing = map.get(screening.auditoriumId);
    if (existing) {
      existing.screenings.push(screening);
      if (!existing.formats.includes(screening.format)) {
        existing.formats.push(screening.format);
      }
    } else {
      map.set(screening.auditoriumId, {
        auditoriumId: screening.auditoriumId,
        auditoriumName: screening.auditoriumName,
        chain: screening.chain,
        experience: screening.experience,
        formats: [screening.format],
        screenings: [screening],
      });
    }
  }
  return Array.from(map.values()).map((group) => ({
    ...group,
    screenings: [...group.screenings].sort((a, b) =>
      a.showtime.localeCompare(b.showtime)
    ),
  }));
}
