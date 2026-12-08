export type DetailedSeatCategory =
  | "CLASSIC"
  | "PRIME"
  | "ROYAL_RECLINER"
  | "ROYAL_SOFA"
  | "VIP_LOUNGE"
  | "BALCONY";

export interface RawSeatRecord {
  id: string;
  mesh_name: string;
  row: string;
  seat_number: number;
  category: "CLASSIC" | "PRIME" | "ROYAL" | "BALCONY";
  deck: "main" | "balcony";
  position: [number, number, number];
  matrix_column_major: number[];
  seat_view: {
    position: [number, number, number];
    target: [number, number, number];
    quaternion_xyzw: [number, number, number, number];
    vertical_fov_degrees: number;
    obstruction: string | null;
    glass_obstruction: boolean;
  };
}

export interface EnrichedSeat extends RawSeatRecord {
  detailedCategory: DetailedSeatCategory;
  categoryLabel: string;
  price: number;
  displayCode: string;
  sofaPairLabel?: string;
}

export interface CategoryPricingConfig {
  id: DetailedSeatCategory;
  label: string;
  price: number;
  capacity: number;
  description: string;
}

export const SEAT_CATEGORY_PRICING: Record<DetailedSeatCategory, CategoryPricingConfig> = {
  CLASSIC: {
    id: "CLASSIC",
    label: "Classic",
    price: 249,
    capacity: 80,
    description: "Front-tier plush burgundy velvet seating (Rows A–D)",
  },
  PRIME: {
    id: "PRIME",
    label: "Prime",
    price: 399,
    capacity: 100,
    description: "Mid-auditorium acoustic sweet spot (Rows E–I)",
  },
  ROYAL_RECLINER: {
    id: "ROYAL_RECLINER",
    label: "Royal Recliner",
    price: 599,
    capacity: 16,
    description: "Elevated lounge recliners with generous legroom (Row R1)",
  },
  ROYAL_SOFA: {
    id: "ROYAL_SOFA",
    label: "Royal Sofa",
    price: 799,
    capacity: 12,
    description: "6 double luxury sofas, priced per occupant (Row R2)",
  },
  VIP_LOUNGE: {
    id: "VIP_LOUNGE",
    label: "VIP Single Lounge",
    price: 999,
    capacity: 2,
    description: "Private corner suite loungers with panoramic sightlines (Row R2)",
  },
  BALCONY: {
    id: "BALCONY",
    label: "Balcony",
    price: 499,
    capacity: 40,
    description: "Upper-tier mezzanine overlooking the auditorium (Rows B1–B2)",
  },
};

export function resolveDetailedCategory(seat: RawSeatRecord): DetailedSeatCategory {
  if (seat.category === "CLASSIC") return "CLASSIC";
  if (seat.category === "PRIME") return "PRIME";
  if (seat.category === "BALCONY") return "BALCONY";

  // ROYAL (30 seats total): R1 (16) = Royal Recliner; R2 outer (1 & 14) = VIP Single Lounge; R2 inner (2-13) = Royal Sofa (12 occupants across 6 double sofas)
  if (seat.row === "R1") return "ROYAL_RECLINER";
  if (seat.row === "R2" && (seat.seat_number === 1 || seat.seat_number === 14)) {
    return "VIP_LOUNGE";
  }
  return "ROYAL_SOFA";
}

export function enrichSeat(seat: RawSeatRecord): EnrichedSeat {
  const detailedCategory = resolveDetailedCategory(seat);
  const config = SEAT_CATEGORY_PRICING[detailedCategory];
  const displayCode = `${seat.row}-${String(seat.seat_number).padStart(2, "0")}`;

  let sofaPairLabel: string | undefined;
  if (detailedCategory === "ROYAL_SOFA") {
    const pairIndex = Math.floor((seat.seat_number - 2) / 2) + 1;
    const side = seat.seat_number % 2 === 0 ? "Left" : "Right";
    sofaPairLabel = `Sofa ${pairIndex} (${side} Occupant)`;
  }

  return {
    ...seat,
    detailedCategory,
    categoryLabel: config.label,
    price: config.price,
    displayCode,
    sofaPairLabel,
  };
}

export interface ScreeningDateOption {
  id: string;
  label: string;
  sublabel: string;
}

export const SCREENING_DATES: ScreeningDateOption[] = [
  { id: "today", label: "Today", sublabel: "Evening & Night" },
  { id: "tomorrow", label: "Tomorrow", sublabel: "All Shows" },
  { id: "weekend", label: "Sat, Dec 12", sublabel: "Weekend IMAX" },
];

export const SCREENING_TIMES = ["14:15", "17:45", "21:15"] as const;

export const MOVIE_LANGUAGES: Record<string, string[]> = {
  doomsday: ["English (IMAX)", "Hindi"],
  ramayana: ["Hindi", "Tamil", "Telugu"],
  king: ["Hindi", "English"],
};

export interface DemoBookingRecord {
  bookingRef: string;
  movieId: string;
  movieTitle: string;
  dateId: string;
  showtime: string;
  language: string;
  seatIds: string[];
  seatCodes: string[];
  totalAmount: number;
  createdAt: string;
  mode: "DEMO";
}

const DEMO_BOOKINGS_STORAGE_KEY = "cineverse_demo_bookings_v1";
const DEMO_HOLDS_STORAGE_KEY = "cineverse_demo_holds_v1";

/**
 * Deterministic baseline demo booked seats for each screening slot so availability is realistic
 * and consistent across 3D and 2D views.
 */
export function getBaselineBookedSeatIds(
  movieId: string,
  dateId: string,
  showtime: string
): Set<string> {
  const seed = `${movieId}|${dateId}|${showtime}`;
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }

  const presetPools = [
    "SEAT_PRIME_F_008",
    "SEAT_PRIME_F_009",
    "SEAT_PRIME_F_010",
    "SEAT_PRIME_G_011",
    "SEAT_PRIME_G_012",
    "SEAT_CLASSIC_C_009",
    "SEAT_CLASSIC_C_010",
    "SEAT_ROYAL_R1_007",
    "SEAT_ROYAL_R1_008",
    "SEAT_ROYAL_R2_006",
    "SEAT_BALCONY_B1_010",
    "SEAT_BALCONY_B1_011",
  ];

  const booked = new Set<string>();
  presetPools.forEach((id, idx) => {
    if ((hash + idx * 7) % 3 !== 0) {
      booked.add(id);
    }
  });
  return booked;
}

export function getScreeningSlotKey(
  movieId: string,
  dateId: string,
  showtime: string
): string {
  return `${movieId}::${dateId}::${showtime}`;
}

export function loadSavedDemoBookings(): DemoBookingRecord[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(DEMO_BOOKINGS_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as DemoBookingRecord[]) : [];
  } catch {
    return [];
  }
}

export function saveDemoBooking(record: DemoBookingRecord): void {
  if (typeof window === "undefined") return;
  try {
    const existing = loadSavedDemoBookings();
    localStorage.setItem(
      DEMO_BOOKINGS_STORAGE_KEY,
      JSON.stringify([record, ...existing])
    );
  } catch {
    // Ignore storage errors
  }
}

export function loadActiveHolds(slotKey: string): Set<string> {
  if (typeof window === "undefined") return new Set();
  try {
    const raw = localStorage.getItem(DEMO_HOLDS_STORAGE_KEY);
    if (!raw) return new Set();
    const map = JSON.parse(raw) as Record<string, { seatIds: string[]; expiresAt: number }>;
    const entry = map[slotKey];
    if (!entry || entry.expiresAt < Date.now()) return new Set();
    return new Set(entry.seatIds);
  } catch {
    return new Set();
  }
}

export function saveActiveHolds(slotKey: string, seatIds: string[]): void {
  if (typeof window === "undefined") return;
  try {
    const raw = localStorage.getItem(DEMO_HOLDS_STORAGE_KEY);
    const map = raw
      ? (JSON.parse(raw) as Record<string, { seatIds: string[]; expiresAt: number }>)
      : {};
    map[slotKey] = {
      seatIds,
      expiresAt: Date.now() + 5 * 60 * 1000,
    };
    localStorage.setItem(DEMO_HOLDS_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage errors
  }
}

export function validateAndComputeBookingTotal(
  selectedIds: string[],
  seatsById: Map<string, EnrichedSeat>,
  bookedSet: Set<string>
): { valid: boolean; total: number; seats: EnrichedSeat[]; conflictIds: string[] } {
  const seats: EnrichedSeat[] = [];
  const conflictIds: string[] = [];
  let total = 0;

  for (const id of selectedIds) {
    const seat = seatsById.get(id);
    if (!seat) continue;
    if (bookedSet.has(id)) {
      conflictIds.push(id);
    } else {
      seats.push(seat);
      total += seat.price;
    }
  }

  return {
    valid: conflictIds.length === 0 && seats.length > 0,
    total,
    seats,
    conflictIds,
  };
}
