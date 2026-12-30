const HOLDS_STORAGE_KEY = "cineverse_seat_holds_v1";
const USER_BOOKED_STORAGE_KEY = "cineverse_user_booked_seats_v1";
export const HOLD_DURATION_MS = 7 * 60 * 1000;

interface SeatHoldEntry {
  screeningId: string;
  seatIds: string[];
  expiresAt: string;
}

type UserBookedMap = Record<string, string[]>;

function isBrowser(): boolean {
  return typeof window !== "undefined";
}

function readHoldsMap(): Record<string, SeatHoldEntry> {
  if (!isBrowser()) return {};
  try {
    const raw = window.localStorage.getItem(HOLDS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, SeatHoldEntry>;
    const now = Date.now();
    const active: Record<string, SeatHoldEntry> = {};
    let changed = false;
    for (const [k, v] of Object.entries(parsed)) {
      if (v && new Date(v.expiresAt).getTime() > now && v.seatIds?.length > 0) {
        active[k] = v;
      } else {
        changed = true;
      }
    }
    if (changed) {
      window.localStorage.setItem(HOLDS_STORAGE_KEY, JSON.stringify(active));
    }
    return active;
  } catch {
    return {};
  }
}

function writeHoldsMap(map: Record<string, SeatHoldEntry>): void {
  if (!isBrowser()) return;
  try {
    window.localStorage.setItem(HOLDS_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota errors
  }
}

function readUserBookedMap(): UserBookedMap {
  if (!isBrowser()) return {};
  try {
    const raw = window.localStorage.getItem(USER_BOOKED_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as UserBookedMap) : {};
  } catch {
    return {};
  }
}

function writeUserBookedMap(map: UserBookedMap): void {
  if (!isBrowser()) return;
  try {
    window.localStorage.setItem(USER_BOOKED_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota errors
  }
}

const GRAND_BASELINE_POOL = [
  "SEAT_PRIME_F_008",
  "SEAT_PRIME_F_009",
  "SEAT_PRIME_F_010",
  "SEAT_PRIME_G_011",
  "SEAT_PRIME_G_012",
  "SEAT_CLASSIC_C_009",
  "SEAT_CLASSIC_C_010",
  "SEAT_ROYAL_K_005",
  "SEAT_ROYAL_K_006",
  "SEAT_ROYAL_L_005",
  "SEAT_PRIME_H_010",
  "SEAT_PRIME_H_011",
];

const IMAX_BASELINE_POOL = [
  "G12",
  "G13",
  "G14",
  "H14",
  "H15",
  "H16",
  "J11",
  "J12",
  "K13",
  "K14",
  "L15",
  "L16",
  "F10",
  "F11",
];

export function getBaselineBookedSeats(
  screeningId: string,
  auditoriumId = "cineverse-grand"
): string[] {
  let hash = 0;
  for (let i = 0; i < screeningId.length; i++) {
    hash = (hash * 31 + screeningId.charCodeAt(i)) >>> 0;
  }
  const pool = auditoriumId.toLowerCase().includes("imax")
    ? IMAX_BASELINE_POOL
    : GRAND_BASELINE_POOL;

  return pool.filter((_, idx) => (hash + idx * 7) % 3 !== 0);
}

export function getScreeningSeatInventory(
  screeningId: string,
  auditoriumId = "cineverse-grand"
): {
  bookedSeatIds: string[];
  heldSeatIds: string[];
  holdExpiresAt: string | null;
} {
  const baseline = getBaselineBookedSeats(screeningId, auditoriumId);
  const userBooked = readUserBookedMap()[screeningId] ?? [];
  const bookedSet = new Set([...baseline, ...userBooked]);

  const holds = readHoldsMap();
  const activeHold = holds[screeningId];
  const heldSeatIds = activeHold
    ? activeHold.seatIds.filter((id) => !bookedSet.has(id))
    : [];

  return {
    bookedSeatIds: Array.from(bookedSet),
    heldSeatIds,
    holdExpiresAt: heldSeatIds.length > 0 && activeHold ? activeHold.expiresAt : null,
  };
}

export function holdSeats(
  screeningId: string,
  seatIds: string[]
): { expiresAt: string; heldSeatIds: string[] } {
  const holds = readHoldsMap();
  const existing = holds[screeningId];
  const merged = Array.from(
    new Set([...(existing?.seatIds ?? []), ...seatIds])
  );
  const expiresAt =
    existing && new Date(existing.expiresAt).getTime() > Date.now()
      ? existing.expiresAt
      : new Date(Date.now() + HOLD_DURATION_MS).toISOString();

  holds[screeningId] = {
    screeningId,
    seatIds: merged,
    expiresAt,
  };
  writeHoldsMap(holds);
  return { expiresAt, heldSeatIds: merged };
}

export function releaseSeats(screeningId: string, seatIds?: string[]): void {
  const holds = readHoldsMap();
  if (!holds[screeningId]) return;

  if (!seatIds || seatIds.length === 0) {
    delete holds[screeningId];
  } else {
    const removeSet = new Set(seatIds);
    const remaining = holds[screeningId].seatIds.filter((id) => !removeSet.has(id));
    if (remaining.length === 0) {
      delete holds[screeningId];
    } else {
      holds[screeningId].seatIds = remaining;
    }
  }
  writeHoldsMap(holds);
}

export function confirmBookedSeats(screeningId: string, seatIds: string[]): void {
  const map = readUserBookedMap();
  const current = new Set(map[screeningId] ?? []);
  seatIds.forEach((id) => current.add(id));
  map[screeningId] = Array.from(current);
  writeUserBookedMap(map);
  releaseSeats(screeningId, seatIds);
}

export function releaseBookedSeats(screeningId: string, seatIds: string[]): void {
  if (!screeningId || seatIds.length === 0) return;
  const map = readUserBookedMap();
  const current = map[screeningId];
  if (!current) return;
  const removeSet = new Set(seatIds);
  const remaining = current.filter((id) => !removeSet.has(id));
  if (remaining.length === 0) {
    delete map[screeningId];
  } else {
    map[screeningId] = remaining;
  }
  writeUserBookedMap(map);
}
