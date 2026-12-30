import { getMovieBySlugOrId } from "@/features/movies/catalogue";
import { resolveAuditoriumType } from "./auditoriumsService";
import { saveLocalBooking } from "./bookingsService";
import {
  confirmBookedSeats,
  HOLD_DURATION_MS,
  holdSeats,
} from "./seatInventoryService";
import type {
  CheckoutLineItem,
  CheckoutSessionPayload,
  ConfirmedTicketRecord,
} from "./types";

export const CHECKOUT_DRAFT_KEY = "cineverse_checkout_draft";
const CHECKOUT_SESSION_KEY = "cineverse_active_checkout_v1";

let parsedCheckout: { raw: string; session: CheckoutSessionPayload } | undefined;
let completedCheckoutId: string | undefined;

function isBrowser(): boolean {
  return typeof window !== "undefined";
}

export function getDemoConvenienceFeePaise(seatCount: number): number {
  return Math.max(0, seatCount) * 2000;
}

export function generateDemoBookingRef(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "";
  for (let i = 0; i < 6; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return `DEMO-CV${code}`;
}

export interface CreateCheckoutInput {
  auditoriumId: string;
  auditoriumName: string;
  city?: string;
  movieSlug: string;
  movieTitle?: string;
  posterSrc?: string;
  language?: string;
  format?: string;
  screeningId: string;
  screeningDate: string;
  showtime: string;
  seatIds: string[];
  seatCodes: string[];
  lineItems: CheckoutLineItem[];
  returnUrl: string;
}

export function createCheckoutSession(
  input: CreateCheckoutInput
): CheckoutSessionPayload {
  const movie = getMovieBySlugOrId(input.movieSlug);
  const subtotalPaise = input.lineItems.reduce(
    (sum, item) => sum + item.totalPaise,
    0
  );
  const seatCount = input.seatCodes.length || input.seatIds.length;
  const feePaise = getDemoConvenienceFeePaise(seatCount);
  const totalPaise = subtotalPaise + feePaise;

  const { expiresAt } = holdSeats(input.screeningId, input.seatIds);

  const payload: CheckoutSessionPayload = {
    checkoutId: `chk_${Date.now().toString(36)}_${Math.random()
      .toString(36)
      .slice(2, 7)}`,
    auditoriumType: resolveAuditoriumType(
      input.auditoriumId || input.auditoriumName
    ),
    auditoriumId: input.auditoriumId,
    auditoriumName: input.auditoriumName,
    city: input.city || "Mumbai",
    movieSlug: movie?.slug || input.movieSlug,
    movieTitle: movie?.title || input.movieTitle || "Featured Film",
    posterSrc: movie?.poster || input.posterSrc || "/movies/doomsday/poster.jpg",
    language: input.language || movie?.originalLanguage || "English",
    format: input.format || "IMAX / Laser",
    screeningId: input.screeningId,
    screeningDate: input.screeningDate,
    showtime: input.showtime,
    seatIds: input.seatIds,
    seatCodes: input.seatCodes,
    lineItems: input.lineItems,
    subtotalPaise,
    feePaise,
    totalPaise,
    isDemo: true,
    paymentMode: "demo",
    expiresAt:
      expiresAt || new Date(Date.now() + HOLD_DURATION_MS).toISOString(),
    returnUrl: input.returnUrl,
  };

  if (isBrowser()) {
    try {
      window.sessionStorage.setItem(
        CHECKOUT_SESSION_KEY,
        JSON.stringify(payload)
      );
    } catch {
      throw new Error("Unable to save checkout in browser storage.");
    }
  }

  return payload;
}

export function getCheckoutSession(): {
  session: CheckoutSessionPayload | null;
  expired: boolean;
} {
  if (!isBrowser()) return { session: null, expired: false };
  try {
    const raw = window.sessionStorage.getItem(CHECKOUT_SESSION_KEY);
    if (!raw) return { session: null, expired: false };
    const parsed = parsedCheckout?.raw === raw
      ? parsedCheckout.session
      : JSON.parse(raw) as CheckoutSessionPayload;
    if (!parsed || !Number.isFinite(Date.parse(parsed.expiresAt))) {
      return { session: null, expired: false };
    }
    parsedCheckout = { raw, session: parsed };
    if (new Date(parsed.expiresAt).getTime() <= Date.now()) {
      return { session: parsed, expired: true };
    }
    return { session: parsed, expired: false };
  } catch {
    return { session: null, expired: false };
  }
}

export function updateCheckoutCustomerDetails(customer: {
  fullName: string;
  email: string;
  phone: string;
}): { ok: boolean; session?: CheckoutSessionPayload; error?: string } {
  const { session, expired } = getCheckoutSession();
  if (!session) {
    return { ok: false, error: "No active checkout session found." };
  }
  if (expired) {
    return { ok: false, error: "Your 7-minute seat hold has expired." };
  }

  const fullName = customer.fullName.trim();
  const email = customer.email.trim();
  const phone = customer.phone.replace(/\D/g, "");

  if (fullName.length < 2) {
    return { ok: false, error: "Please enter your full name." };
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { ok: false, error: "Please enter a valid email address." };
  }
  if (!/^[6-9]\d{9}$/.test(phone)) {
    return { ok: false, error: "Please enter a valid 10-digit mobile number." };
  }

  const updated: CheckoutSessionPayload = {
    ...session,
    customer: { fullName, email, phone },
  };

  if (isBrowser()) {
    try {
      window.sessionStorage.setItem(
        CHECKOUT_SESSION_KEY,
        JSON.stringify(updated)
      );
    } catch {
      return { ok: false, error: "Unable to save your contact details in browser storage." };
    }
  }

  return { ok: true, session: updated };
}

export function completeSimulatedPayment(
  paymentMethod: "upi" | "card" | "netbanking"
): { ok: boolean; ticket?: ConfirmedTicketRecord; error?: string } {
  const { session, expired } = getCheckoutSession();
  if (!session) {
    return { ok: false, error: "No active checkout session found." };
  }
  if (expired) {
    return { ok: false, error: "Your 7-minute seat hold has expired." };
  }

  if (completedCheckoutId === session.checkoutId) {
    return { ok: false, error: "This checkout has already been confirmed." };
  }

  const bookingRef = generateDemoBookingRef();
  const seatCategoryLabel =
    session.lineItems.map((i) => i.category).join(" / ") || "Standard";

  const ticket: ConfirmedTicketRecord = {
    bookingRef,
    checkoutId: session.checkoutId,
    auditoriumType: session.auditoriumType,
    auditoriumName: session.auditoriumName,
    city: session.city,
    movieSlug: session.movieSlug,
    movieTitle: session.movieTitle,
    posterSrc: session.posterSrc,
    language: session.language,
    format: session.format,
    screeningDate: session.screeningDate,
    showtime: session.showtime,
    seatCodes: session.seatCodes,
    seatCategoryLabel,
    lineItems: session.lineItems,
    subtotalPaise: session.subtotalPaise,
    feePaise: session.feePaise,
    totalPaise: session.totalPaise,
    customerName: session.customer?.fullName || "CineVerse Guest",
    customerEmail: session.customer?.email,
    paymentMethod,
    isDemo: true,
    confirmedAt: new Date().toISOString(),
    returnUrl: session.returnUrl,
  };

  const savedBooking = saveLocalBooking(ticket, {
    screeningId: session.screeningId,
    seatIds: session.seatIds,
  });
  if (!savedBooking) {
    return { ok: false, error: "Unable to save your booking. Free up browser storage and try again." };
  }
  completedCheckoutId = session.checkoutId;
  confirmBookedSeats(session.screeningId, session.seatIds);

  if (isBrowser()) {
    try {
      window.sessionStorage.removeItem(CHECKOUT_SESSION_KEY);
      parsedCheckout = undefined;
      window.sessionStorage.removeItem(CHECKOUT_DRAFT_KEY);
    } catch {
      // Ignore
    }
  }

  return { ok: true, ticket };
}
