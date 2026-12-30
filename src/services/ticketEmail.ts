import type { ConfirmedTicketRecord } from "./types";

type Delivery = { ok: true } | { ok: false; error: string };
const pending = new Map<string, Promise<Delivery>>();
const unavailable = "Email delivery unavailable right now.";

// Payment and confirmation can mount in different orders during navigation.
// Share one request, and remember only SMTP-confirmed sends across reloads.
export function deliverTicket(ticket: ConfirmedTicketRecord, resend = false): Promise<Delivery> {
  const { bookingRef, movieTitle, auditoriumName, city, screeningDate, showtime,
    language, format, seatCodes, totalPaise, customerName, customerEmail, posterSrc } = ticket;
  if (!customerEmail) {
    return Promise.resolve({ ok: false, error: "This booking has no email address." });
  }
  const key = "cineverse_ticket_accepted_v1:" + bookingRef;
  const existing = pending.get(key);
  if (existing) return existing;
  try {
    if (!resend && localStorage.getItem(key) === customerEmail) {
      return Promise.resolve({ ok: true });
    }
  } catch {
    // The server also checks for duplicates when storage is unavailable.
  }

  const request = async (): Promise<Delivery> => {
    try {
      const response = await fetch("/api/send-ticket", {
        method: "POST",
        keepalive: true,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ bookingRef, movieTitle, auditoriumName, city, screeningDate,
          showtime, language, format, seatCodes, totalPaise, customerName, customerEmail,
          posterSrc, resend }),
      });
      const result = await response.json();
      if (!response.ok || !result?.ok || !result.accepted) {
        return { ok: false, error: result?.error || unavailable };
      }
      try {
        localStorage.setItem(key, customerEmail);
      } catch {
        // The email was accepted even if browser storage is full.
      }
      return { ok: true };
    } catch {
      return { ok: false, error: unavailable };
    }
  };
  const delivery = request().finally(() => pending.delete(key));
  pending.set(key, delivery);
  return delivery;
}
