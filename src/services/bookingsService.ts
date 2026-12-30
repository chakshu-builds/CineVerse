import { releaseBookedSeats } from "./seatInventoryService";
import type { ConfirmedTicketRecord, MyBookingItem } from "./types";

const BOOKINGS_STORAGE_KEY = "cineverse_local_bookings_v1";

interface StoredBookingEntry extends ConfirmedTicketRecord {
  screeningId?: string;
  seatIds?: string[];
  status: "CONFIRMED" | "CANCELLED";
  cancelledAt?: string | null;
}

function isBrowser(): boolean {
  return typeof window !== "undefined";
}

function readStoredBookings(): StoredBookingEntry[] {
  if (!isBrowser()) return [];
  try {
    const raw = window.localStorage.getItem(BOOKINGS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((entry): entry is StoredBookingEntry =>
          entry != null && typeof entry.bookingRef === "string" &&
          typeof entry.screeningDate === "string" && typeof entry.showtime === "string" &&
          Array.isArray(entry.seatCodes))
      : [];
  } catch {
    return [];
  }
}

function writeStoredBookings(entries: StoredBookingEntry[]): boolean {
  if (!isBrowser()) return false;
  try {
    window.localStorage.setItem(BOOKINGS_STORAGE_KEY, JSON.stringify(entries));
    return true;
  } catch {
    return false;
  }
}

function getScreeningStartMs(screeningDate: string, showtime: string): number {
  const timeMatch = /^(\d{1,2}):(\d{2})$/.exec(showtime.trim());
  const hh = timeMatch ? timeMatch[1].padStart(2, "0") : "19";
  const mm = timeMatch ? timeMatch[2] : "30";
  const dt = new Date(`${screeningDate}T${hh}:${mm}:00+05:30`);
  return Number.isNaN(dt.getTime()) ? Date.now() + 86_400_000 : dt.getTime();
}

function toMyBookingItem(entry: StoredBookingEntry, nowMs = Date.now()): MyBookingItem {
  const startMs = getScreeningStartMs(entry.screeningDate, entry.showtime);
  const classification: MyBookingItem["classification"] =
    entry.status === "CANCELLED"
      ? "cancelled"
      : startMs >= nowMs
        ? "upcoming"
        : "past";

  return {
    ...entry,
    classification,
    canCancel: entry.status === "CONFIRMED" && startMs > nowMs,
  };
}

export function saveLocalBooking(
  ticket: ConfirmedTicketRecord,
  meta?: { screeningId?: string; seatIds?: string[] }
): MyBookingItem | null {
  const existing = readStoredBookings().filter(
    (b) => b.bookingRef !== ticket.bookingRef
  );
  const entry: StoredBookingEntry = {
    ...ticket,
    screeningId: meta?.screeningId,
    seatIds: meta?.seatIds,
    status: "CONFIRMED",
    cancelledAt: null,
  };
  return writeStoredBookings([entry, ...existing]) ? toMyBookingItem(entry) : null;
}

export function updateLocalBookingEmail(
  bookingRef: string,
  customerEmail: string
): void {
  const entries = readStoredBookings();
  const idx = entries.findIndex((b) => b.bookingRef === bookingRef);
  if (idx === -1) return;
  entries[idx] = { ...entries[idx], customerEmail: customerEmail.trim() };
  writeStoredBookings(entries);
}

export function listLocalBookings(): {
  upcoming: MyBookingItem[];
  past: MyBookingItem[];
  cancelled: MyBookingItem[];
  all: MyBookingItem[];
} {
  const nowMs = Date.now();
  const items = readStoredBookings()
    .map((e) => toMyBookingItem(e, nowMs))
    .sort((a, b) => b.confirmedAt.localeCompare(a.confirmedAt));

  return {
    upcoming: items.filter((i) => i.classification === "upcoming"),
    past: items.filter((i) => i.classification === "past"),
    cancelled: items.filter((i) => i.classification === "cancelled"),
    all: items,
  };
}

export function getLocalBookingByRef(bookingRef: string): MyBookingItem | null {
  const entry = readStoredBookings().find((b) => b.bookingRef === bookingRef);
  return entry ? toMyBookingItem(entry) : null;
}

export function cancelLocalBooking(bookingRef: string): {
  ok: boolean;
  booking?: MyBookingItem;
  error?: string;
} {
  const entries = readStoredBookings();
  const idx = entries.findIndex((b) => b.bookingRef === bookingRef);
  if (idx === -1) {
    return { ok: false, error: "Booking not found." };
  }

  const target = entries[idx];
  if (target.status === "CANCELLED") {
    return { ok: false, error: "Booking is already cancelled." };
  }

  const startMs = getScreeningStartMs(target.screeningDate, target.showtime);
  if (startMs <= Date.now()) {
    return { ok: false, error: "Past screenings cannot be cancelled." };
  }

  const updated: StoredBookingEntry = {
    ...target,
    status: "CANCELLED",
    cancelledAt: new Date().toISOString(),
  };
  entries[idx] = updated;
  writeStoredBookings(entries);

  if (target.screeningId && target.seatIds && target.seatIds.length > 0) {
    releaseBookedSeats(target.screeningId, target.seatIds);
  }

  return { ok: true, booking: toMyBookingItem(updated) };
}
