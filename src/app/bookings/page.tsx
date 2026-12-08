"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

interface BookingSummaryItem {
  bookingRef: string;
  movieTitle: string;
  auditoriumName: string;
  screeningDate: string;
  showtime: string;
  language: string;
  totalPaise: number;
  isDemo: boolean;
  items: Array<{ seatCode: string }>;
}

export default function BookingsHistoryPage() {
  const router = useRouter();
  const [bookings, setBookings] = useState<BookingSummaryItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/bookings")
      .then((r) => r.json())
      .then((d) => setBookings(d.bookings ?? []))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="min-h-screen bg-[#0D090B] text-[#F7F3EE]">
      <header className="border-b border-[#F7F3EE]/8 px-6 py-4 sm:px-10">
        <div className="mx-auto flex max-w-4xl items-center justify-between">
          <button
            type="button"
            onClick={() => router.push("/")}
            className="cursor-pointer text-base font-semibold tracking-[0.2em] uppercase"
            style={{ fontFamily: "var(--font-display)" }}
          >
            CINEVERSE
          </button>
          <button
            type="button"
            onClick={() => router.push("/")}
            className="cursor-pointer text-xs text-[#C9B9BE] hover:text-[#F7F3EE]"
          >
            Back to Films
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-6 py-10 sm:px-10">
        <p className="text-[10px] font-semibold tracking-[0.2em] text-[#C9B9BE] uppercase">
          Session Booking History
        </p>
        <h1
          className="mt-1 text-3xl font-semibold text-[#F7F3EE]"
          style={{ fontFamily: "var(--font-display)" }}
        >
          Your Demo Reservations
        </h1>

        {loading ? (
          <p className="mt-8 text-xs text-[#C9B9BE]">Loading reservations...</p>
        ) : bookings.length === 0 ? (
          <div className="mt-8 rounded-xl border border-[#350B1B] bg-[#160D12] p-8 text-center">
            <p className="text-sm text-[#C9B9BE]">
              No demo reservations found in this session yet.
            </p>
          </div>
        ) : (
          <div className="mt-6 space-y-4">
            {bookings.map((b) => (
              <div
                key={b.bookingRef}
                className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#350B1B] bg-[#160D12] p-5"
              >
                <div>
                  <p className="font-mono text-xs text-[#C87890]">{b.bookingRef}</p>
                  <h2
                    className="mt-0.5 text-xl font-semibold text-[#F7F3EE]"
                    style={{ fontFamily: "var(--font-display)" }}
                  >
                    {b.movieTitle}
                  </h2>
                  <p className="text-xs text-[#C9B9BE]">
                    {b.screeningDate} · {b.showtime} · {b.language} · Seats:{" "}
                    {b.items.map((i) => i.seatCode).join(", ")}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => router.push(`/ticket/${encodeURIComponent(b.bookingRef)}`)}
                  className="cursor-pointer rounded-lg bg-[#72132F] px-4 py-2 text-xs font-semibold tracking-[0.1em] uppercase hover:bg-[#8E1F42]"
                >
                  View Digital Ticket
                </button>
              </div>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
