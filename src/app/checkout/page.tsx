"use client";

import React, { Suspense, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, Clock, ShieldCheck, Ticket } from "lucide-react";

interface SeatInfo {
  seatId: string;
  displayCode: string;
  detailedCategory: string;
  sofaPairLabel?: string | null;
  pricePaise: number;
  heldByMe: boolean;
  holdExpiresAt: string | null;
}

interface ScreeningPayload {
  screening: {
    id: string;
    movieId: string;
    movieTitle: string;
    auditoriumName: string;
    screeningDate: string;
    showtime: string;
    language: string;
    isDemo: boolean;
  };
  feePaise: number;
  myHoldExpiresAt: string | null;
  seats: SeatInfo[];
}

const CATEGORY_LABELS: Record<string, string> = {
  CLASSIC: "Classic",
  PRIME: "Prime",
  ROYAL_RECLINER: "Royal Recliner",
  ROYAL_SOFA: "Royal Sofa",
  VIP_LOUNGE: "VIP Single Lounge",
  BALCONY: "Balcony",
};

function formatInr(paise: number): string {
  return `₹${Math.round(paise / 100)}`;
}

function CheckoutInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const screeningId = searchParams.get("screeningId") ?? "";
  const seatIdsParam = searchParams.get("seats") ?? "";
  const guestsParam = Number(searchParams.get("guests") ?? "1");

  const requestedSeatIds = useMemo(
    () =>
      seatIdsParam
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean),
    [seatIdsParam]
  );

  const [payload, setPayload] = useState<ScreeningPayload | null>(null);
  const [loading, setLoading] = useState(() => Boolean(screeningId));
  const [error, setError] = useState<string | null>(() =>
    screeningId ? null : "Missing screening selection."
  );
  const [submitting, setSubmitting] = useState(false);

  const [customerName, setCustomerName] = useState("");
  const [customerEmail, setCustomerEmail] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [idempotencyKey] = useState(() =>
    typeof crypto !== "undefined" && crypto.randomUUID
      ? crypto.randomUUID()
      : `cv-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
  );

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!screeningId) return;
    let cancelled = false;
    fetch(`/api/screenings/${encodeURIComponent(screeningId)}/seats`)
      .then((r) => r.json().then((d) => ({ ok: r.ok, d })))
      .then(({ ok, d }) => {
        if (cancelled) return;
        if (!ok) {
          setError(d.error || "Unable to load screening details.");
          return;
        }
        setPayload(d as ScreeningPayload);
      })
      .catch(() => {
        if (!cancelled) setError("Network error while loading reservation details.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [screeningId]);

  const heldSeats = useMemo(() => {
    if (!payload) return [];
    const byId = new Map(payload.seats.map((s) => [s.seatId, s]));
    const matched = requestedSeatIds
      .map((id) => byId.get(id))
      .filter((s): s is SeatInfo => Boolean(s && s.heldByMe));
    if (matched.length > 0) return matched;
    return payload.seats.filter((s) => s.heldByMe);
  }, [payload, requestedSeatIds]);

  const subtotalPaise = useMemo(
    () => heldSeats.reduce((sum, s) => sum + s.pricePaise, 0),
    [heldSeats]
  );
  const feePaise = payload?.feePaise ?? 2900;
  const totalPaise = subtotalPaise + feePaise;

  const holdRemainingSec = useMemo(() => {
    const exp = heldSeats[0]?.holdExpiresAt ?? payload?.myHoldExpiresAt;
    if (!exp) return 0;
    return Math.max(0, Math.floor((new Date(exp).getTime() - nowMs) / 1000));
  }, [heldSeats, payload, nowMs]);

  const holdExpired = heldSeats.length === 0 || holdRemainingSec <= 0;

  const handleEditSeats = () => {
    if (!payload) {
      router.push("/book");
      return;
    }
    const params = new URLSearchParams({
      movie: payload.screening.movieId,
      screeningId: payload.screening.id,
      guests: String(Math.max(1, guestsParam || heldSeats.length || 1)),
    });
    router.push(`/book?${params.toString()}`);
  };

  const handleConfirm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payload || holdExpired || submitting) return;
    setError(null);
    setSubmitting(true);

    try {
      const res = await fetch("/api/bookings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          screeningId: payload.screening.id,
          seatIds: heldSeats.map((s) => s.seatId),
          customerName: customerName.trim(),
          customerEmail: customerEmail.trim(),
          customerPhone: customerPhone.trim() || undefined,
          guestCount: Math.max(heldSeats.length, guestsParam || 1),
          idempotencyKey,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Unable to confirm demo reservation.");
        setSubmitting(false);
        return;
      }

      if (data.accessToken && data.booking?.bookingRef) {
        try {
          sessionStorage.setItem(
            `cineverse_ticket_access_${data.booking.bookingRef}`,
            data.accessToken
          );
        } catch {
          // Ignore storage error
        }
      }

      router.push(`/ticket/${encodeURIComponent(data.booking.bookingRef)}`);
    } catch {
      setError("Network error while confirming reservation.");
      setSubmitting(false);
    }
  };

  const mins = String(Math.floor(holdRemainingSec / 60)).padStart(2, "0");
  const secs = String(holdRemainingSec % 60).padStart(2, "0");

  return (
    <div className="min-h-screen bg-[#0D090B] text-[#F7F3EE]">
      <header className="border-b border-[#F7F3EE]/8 bg-[#0D090B] px-6 py-4 sm:px-10">
        <div className="mx-auto flex max-w-5xl items-center justify-between">
          <button
            type="button"
            onClick={handleEditSeats}
            className="flex cursor-pointer items-center gap-2 text-xs font-medium text-[#C9B9BE] transition-colors hover:text-[#F7F3EE]"
          >
            <ArrowLeft size={15} />
            <span>Edit Seats</span>
          </button>
          <span
            className="text-base font-semibold tracking-[0.2em] text-[#F7F3EE] uppercase"
            style={{ fontFamily: "var(--font-display)" }}
          >
            CINEVERSE
          </span>
          <span className="text-[11px] tracking-[0.14em] text-[#C9B9BE] uppercase">
            Demo Checkout
          </span>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-6 py-10 sm:px-10">
        {loading ? (
          <div className="py-20 text-center text-xs tracking-[0.18em] text-[#C9B9BE] uppercase">
            Preparing booking summary...
          </div>
        ) : !payload ? (
          <div className="rounded-xl border border-[#350B1B] bg-[#160D12] p-8 text-center">
            <p className="text-sm text-[#C87890]">{error ?? "Screening not found."}</p>
            <button
              type="button"
              onClick={() => router.push("/")}
              className="mt-4 cursor-pointer rounded bg-[#72132F] px-5 py-2.5 text-xs font-semibold tracking-[0.12em] uppercase"
            >
              Return Home
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
            {/* Left: Customer Details Form */}
            <section className="lg:col-span-7">
              <p className="text-[10px] font-semibold tracking-[0.18em] text-[#C9B9BE] uppercase">
                Guest Reservation · No Account Required
              </p>
              <h1
                className="mt-1 text-3xl font-semibold text-[#F7F3EE] sm:text-4xl"
                style={{ fontFamily: "var(--font-display)" }}
              >
                Confirm your demo reservation
              </h1>
              <p className="mt-2 text-xs leading-relaxed text-[#C9B9BE]">
                This is an interactive demo booking. No real payment is processed and no commercial ticket is issued.
              </p>

              <form onSubmit={handleConfirm} className="mt-6 space-y-4">
                <div>
                  <label
                    htmlFor="customer-name"
                    className="mb-1.5 block text-[11px] font-semibold tracking-[0.12em] text-[#C9B9BE] uppercase"
                  >
                    Full Name
                  </label>
                  <input
                    id="customer-name"
                    type="text"
                    required
                    minLength={2}
                    maxLength={80}
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="Aarav Mehta"
                    className="w-full rounded-lg border border-[#F7F3EE]/15 bg-[#160D12] px-4 py-3 text-sm text-[#F7F3EE] placeholder:text-[#C9B9BE]/40 focus:border-[#72132F] focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="customer-email"
                    className="mb-1.5 block text-[11px] font-semibold tracking-[0.12em] text-[#C9B9BE] uppercase"
                  >
                    Email Address
                  </label>
                  <input
                    id="customer-email"
                    type="email"
                    required
                    maxLength={120}
                    value={customerEmail}
                    onChange={(e) => setCustomerEmail(e.target.value)}
                    placeholder="aarav@example.com"
                    className="w-full rounded-lg border border-[#F7F3EE]/15 bg-[#160D12] px-4 py-3 text-sm text-[#F7F3EE] placeholder:text-[#C9B9BE]/40 focus:border-[#72132F] focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="customer-phone"
                    className="mb-1.5 block text-[11px] font-semibold tracking-[0.12em] text-[#C9B9BE] uppercase"
                  >
                    Phone Number (Optional)
                  </label>
                  <input
                    id="customer-phone"
                    type="tel"
                    maxLength={20}
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                    placeholder="+91 98765 43210"
                    className="w-full rounded-lg border border-[#F7F3EE]/15 bg-[#160D12] px-4 py-3 text-sm text-[#F7F3EE] placeholder:text-[#C9B9BE]/40 focus:border-[#72132F] focus:outline-none"
                  />
                </div>

                {error && (
                  <p role="alert" className="rounded-lg border border-[#72132F] bg-[#350B1B]/60 px-4 py-3 text-xs text-[#F7F3EE]">
                    {error}
                  </p>
                )}

                {holdExpired && (
                  <div className="rounded-lg border border-[#72132F] bg-[#350B1B]/50 p-4 text-xs text-[#F7F3EE]">
                    Your 5-minute seat hold has expired or no seats are held.{" "}
                    <button
                      type="button"
                      onClick={handleEditSeats}
                      className="cursor-pointer font-semibold underline"
                    >
                      Return to the auditorium
                    </button>{" "}
                    to select seats again.
                  </div>
                )}

                <button
                  type="submit"
                  disabled={holdExpired || submitting}
                  className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-lg bg-[#72132F] px-6 py-3.5 text-xs font-semibold tracking-[0.14em] text-[#F7F3EE] uppercase transition-colors hover:bg-[#8E1F42] disabled:cursor-not-allowed disabled:bg-[#241419] disabled:text-[#C9B9BE]/40"
                >
                  <Ticket size={15} />
                  <span>
                    {submitting
                      ? "Confirming Demo Reservation..."
                      : `Confirm Demo Reservation · ${formatInr(totalPaise)}`}
                  </span>
                </button>
              </form>
            </section>

            {/* Right: Authoritative Server Summary */}
            <aside className="lg:col-span-5">
              <div className="rounded-xl border border-[#350B1B] bg-[#160D12] p-6">
                <div className="flex items-center justify-between border-b border-[#F7F3EE]/10 pb-4">
                  <div>
                    <p className="text-[10px] font-semibold tracking-[0.16em] text-[#C87890] uppercase">
                      Demo Screening
                    </p>
                    <h2
                      className="mt-1 text-2xl font-semibold text-[#F7F3EE]"
                      style={{ fontFamily: "var(--font-display)" }}
                    >
                      {payload.screening.movieTitle}
                    </h2>
                    <p className="mt-0.5 text-xs text-[#C9B9BE]">
                      {payload.screening.screeningDate} · {payload.screening.showtime} ·{" "}
                      {payload.screening.language}
                    </p>
                    <p className="text-[11px] text-[#C9B9BE]/80">
                      {payload.screening.auditoriumName}
                    </p>
                  </div>

                  {!holdExpired && (
                    <div className="rounded-lg border border-[#72132F] bg-[#350B1B]/60 px-3 py-2 text-center">
                      <span className="flex items-center justify-center gap-1 text-[9px] tracking-[0.12em] text-[#C9B9BE] uppercase">
                        <Clock size={10} /> Hold
                      </span>
                      <span className="font-mono text-sm font-semibold text-[#F7F3EE]">
                        {mins}:{secs}
                      </span>
                    </div>
                  )}
                </div>

                <div className="my-4 space-y-2.5 border-b border-[#F7F3EE]/10 pb-4">
                  {heldSeats.map((s) => (
                    <div
                      key={s.seatId}
                      className="flex items-center justify-between text-xs"
                    >
                      <div>
                        <span className="font-mono font-semibold text-[#F7F3EE]">
                          {s.displayCode}
                        </span>
                        <span className="ml-2 text-[#C9B9BE]">
                          {CATEGORY_LABELS[s.detailedCategory] ?? s.detailedCategory}
                          {s.sofaPairLabel ? ` · ${s.sofaPairLabel}` : ""}
                        </span>
                      </div>
                      <span className="font-mono text-[#F7F3EE]">
                        {formatInr(s.pricePaise)}
                      </span>
                    </div>
                  ))}
                </div>

                <div className="space-y-2 text-xs">
                  <div className="flex justify-between text-[#C9B9BE]">
                    <span>Seats Subtotal ({heldSeats.length})</span>
                    <span className="font-mono">{formatInr(subtotalPaise)}</span>
                  </div>
                  <div className="flex justify-between text-[#C9B9BE]">
                    <span>Demo Convenience Fee</span>
                    <span className="font-mono">{formatInr(feePaise)}</span>
                  </div>
                  <div className="flex justify-between border-t border-[#F7F3EE]/10 pt-3 text-base font-semibold text-[#F7F3EE]">
                    <span>Total (Demo)</span>
                    <span className="font-mono">{formatInr(totalPaise)}</span>
                  </div>
                </div>

                <div className="mt-5 flex items-start gap-2 rounded-lg bg-[#0D090B]/70 p-3 text-[11px] text-[#C9B9BE]">
                  <ShieldCheck size={14} className="mt-0.5 shrink-0 text-[#C87890]" />
                  <span>
                    Prices are validated server-side from PostgreSQL in integer paise.
                  </span>
                </div>
              </div>
            </aside>
          </div>
        )}
      </main>
    </div>
  );
}

export default function CheckoutPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#0D090B]" />}>
      <CheckoutInner />
    </Suspense>
  );
}
