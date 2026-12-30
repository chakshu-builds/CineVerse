"use client";

import Image from "next/image";

import { formatInrFromPaise, formatShowDate, formatShowTime } from "@/utils/formatters";

import { useHydrated } from "@/hooks/useHydrated";
import React, { useCallback, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Calendar,
  Download,
  Loader2,
  MapPin,
  Share2,
  Ticket,
  X,
} from "lucide-react";
import { CineVerseLogo } from "@/components/brand/CineVerseLogo";
import {
  cancelLocalBooking,
  listLocalBookings,
} from "@/services/bookingsService";
import type { MyBookingItem } from "@/services/types";
import {
  downloadDemoTicketPdf,
  generateDemoTicketPdfBlob,
} from "@/features/tickets/ticketPdf";
import { DigitalTicket } from "./DigitalTicket";

type TabKey = "upcoming" | "past" | "cancelled";

export function MyBookingsView() {
  const hydrated = useHydrated();
  return <BookingsList key={String(hydrated)} hydrated={hydrated} />;
}

function BookingsList({ hydrated }: { hydrated: boolean }) {
  const [tab, setTab] = useState<TabKey>("upcoming");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [bookingsData, setBookingsData] = useState(() => {
    if (!hydrated) {
      return { upcoming: [] as MyBookingItem[], past: [] as MyBookingItem[], cancelled: [] as MyBookingItem[] };
    }
    return listLocalBookings();
  });
  const { upcoming, past, cancelled } = bookingsData;

  const [viewingTicket, setViewingTicket] = useState<MyBookingItem | null>(null);
  const [cancelTarget, setCancelTarget] = useState<MyBookingItem | null>(null);
  const [cancelling, setCancelling] = useState(false);
  const [downloadingRef, setDownloadingRef] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const fetchBookings = useCallback(async () => {
    try {
      const data = listLocalBookings();
      setBookingsData(data);
      setError(null);
    } catch {
      setError("Unable to load your bookings right now.");
    } finally {
      setLoading(false);
    }
  }, []);

  const handleDownload = async (item: MyBookingItem) => {
    setDownloadingRef(item.bookingRef);
    try {
      await downloadDemoTicketPdf(item);
    } finally {
      setDownloadingRef(null);
    }
  };

  const handleShare = async (item: MyBookingItem) => {
    try {
      const { blob, filename } = await generateDemoTicketPdfBlob(item);
      const file = new File([blob], filename, { type: "application/pdf" });
      if (
        typeof navigator !== "undefined" &&
        typeof navigator.share === "function" &&
        typeof navigator.canShare === "function" &&
        navigator.canShare({ files: [file] })
      ) {
        await navigator.share({
          title: `CineVerse Ticket — ${item.movieTitle}`,
          text: `${item.movieTitle} • ${item.auditoriumName} • Seats ${item.seatCodes.join(", ")} (${item.bookingRef})`,
          files: [file],
        });
      } else {
        await downloadDemoTicketPdf(item);
        setToastMsg("Ticket PDF downloaded for sharing.");
      }
    } catch {
      // Ignore user cancel
    }
  };

  const handleConfirmCancel = async () => {
    if (!cancelTarget || cancelling) return;
    setCancelling(true);
    try {
      const result = cancelLocalBooking(cancelTarget.bookingRef);
      if (!result.ok) {
        setToastMsg(result.error || "Unable to cancel this booking.");
        setCancelling(false);
        return;
      }
      setCancelTarget(null);
      setCancelling(false);
      setToastMsg("Booking cancelled and seats released.");
      await fetchBookings();
    } catch {
      setToastMsg("Unable to cancel this booking.");
      setCancelling(false);
    }
  };

  const activeList =
    tab === "upcoming" ? upcoming : tab === "past" ? past : cancelled;

  return (
    <div
      className="relative min-h-[100dvh] overflow-x-hidden bg-[#080808] text-[#F4EEE4]"
      style={{
        backgroundImage:
          "radial-gradient(circle at 18% 18%, rgba(101, 14, 36, 0.30) 0%, rgba(8, 8, 8, 0) 54%)",
      }}
    >
      {/* Header */}
      <header className="sticky top-0 z-30 border-b border-[#C6A36B]/18 bg-[#080808]/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-[1260px] items-center justify-between gap-4 px-4 py-3.5 sm:px-6 lg:px-10">
          <div className="flex items-center gap-6 sm:gap-8">
            <CineVerseLogo compact />

            <nav className="flex items-center gap-5 font-sans text-[14px]">
              <Link
                href="/"
                className="text-[#A39C94] transition-colors hover:text-[#F4EEE4]"
              >
                Movies
              </Link>
              <Link
                href="/my-bookings"
                className="border-b-2 border-[#C6A36B] pb-0.5 font-semibold text-[#F4EEE4]"
              >
                My Bookings
              </Link>
            </nav>
          </div>

          <div className="hidden items-center gap-1.5 font-sans text-[13px] text-[#C6A36B] sm:inline-flex">
            <MapPin className="h-4 w-4" />
            <span>Mumbai</span>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto max-w-[1260px] px-4 pb-20 pt-8 sm:px-6 lg:px-10 lg:pt-12">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="font-serif text-[38px] font-semibold leading-[1.08] text-[#F4EEE4] sm:text-[50px]">
              My Bookings
            </h1>
            <p className="mt-2 font-sans text-[13px] text-[#A39C94]">
              Guest bookings are available on this browser while your session remains active.
            </p>
          </div>

          <Link
            href="/"
            className="inline-flex items-center gap-2 font-sans text-[14px] font-medium text-[#C6A36B] transition-colors hover:text-[#F4EEE4]"
          >
            <span>Explore movies</span>
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        {/* Tabs */}
        <div
          role="tablist"
          aria-label="Booking categories"
          className="mt-8 flex items-center gap-6 border-b border-[#A39C94]/20 sm:gap-9"
        >
          {(
            [
              ["upcoming", "Upcoming", upcoming.length],
              ["past", "Past", past.length],
              ["cancelled", "Cancelled", cancelled.length],
            ] as const
          ).map(([key, label, count]) => {
            const active = tab === key;
            return (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setTab(key)}
                className={`relative flex cursor-pointer items-center gap-2.5 pb-3.5 font-sans text-[15px] transition-colors ${
                  active
                    ? "font-semibold text-[#C6A36B]"
                    : "text-[#A39C94] hover:text-[#F4EEE4]"
                }`}
              >
                <span>{label}</span>
                {key === "upcoming" && count > 0 && (
                  <span className="inline-flex min-w-[22px] items-center justify-center rounded-full bg-[#C6A36B] px-1.5 py-0.5 font-sans text-[11px] font-bold text-[#080808]">
                    {count}
                  </span>
                )}
                {active && (
                  <span className="absolute inset-x-0 bottom-0 h-[2px] bg-[#C6A36B]" />
                )}
              </button>
            );
          })}
        </div>

        {toastMsg && (
          <div className="mt-5 flex items-center justify-between rounded-[10px] border border-[#C6A36B]/40 bg-[#141414] px-4 py-3 font-sans text-[13px] text-[#F4EEE4]">
            <span>{toastMsg}</span>
            <button
              type="button"
              onClick={() => setToastMsg(null)}
              className="cursor-pointer text-[#A39C94] hover:text-[#F4EEE4]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {/* Loading Skeletons */}
        {loading && (
          <div className="mt-8 space-y-5">
            {[0, 1].map((i) => (
              <div
                key={i}
                className="h-[220px] animate-pulse rounded-[16px] border border-[#C6A36B]/20 bg-[#141414]"
              />
            ))}
          </div>
        )}

        {error && !loading && (
          <div className="mt-8 rounded-[14px] border border-[#E57373]/40 bg-[#650E24]/25 p-6 font-sans text-sm text-[#F4EEE4]">
            {error}
          </div>
        )}

        {/* Empty States */}
        {!loading && !error && activeList.length === 0 && (
          <div className="mt-14 flex flex-col items-center justify-center rounded-[16px] border border-[#C6A36B]/20 bg-[#141414]/65 px-6 py-16 text-center">
            <div className="flex h-16 w-16 items-center justify-center rounded-full border border-[#C6A36B]/35 bg-[#650E24]/25 text-[#C6A36B]">
              <Ticket className="h-7 w-7" strokeWidth={1.5} />
            </div>
            <h2 className="mt-5 font-serif text-[28px] font-semibold text-[#F4EEE4]">
              {tab === "upcoming"
                ? "Your next cinematic experience awaits."
                : tab === "past"
                  ? "No past screenings yet."
                  : "No cancelled bookings."}
            </h2>
            <p className="mt-2 max-w-md font-sans text-[14px] text-[#A39C94]">
              {tab === "upcoming"
                ? "Explore movies and book your favourite seats."
                : tab === "past"
                  ? "Completed movie screenings will appear here after showtime."
                  : "Cancelled reservations will be listed here."}
            </p>
            <Link
              href="/"
              className="mt-6 inline-flex min-h-[48px] items-center gap-2 rounded-[10px] bg-[#650E24] px-6 font-serif text-[17px] font-semibold text-[#F4EEE4] transition-colors hover:bg-[#7A132D]"
            >
              <span>Explore Movies</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        )}

        {/* Booking Ticket Cards */}
        {!loading && !error && activeList.length > 0 && (
          <div className="mt-8 space-y-6">
            {activeList.map((item) => {
              const isCancelled = item.status === "CANCELLED";
              const isPast = item.classification === "past";
              return (
                <article
                  key={item.bookingRef}
                  className="relative overflow-hidden rounded-[16px] border border-[#C6A36B]/45 bg-gradient-to-br from-[#2B0813] via-[#17090E] to-[#121013] shadow-xl"
                >
                  <div className="grid grid-cols-1 lg:grid-cols-[1fr_250px]">
                    {/* Left + Center Info */}
                    <div className="flex flex-col gap-5 p-5 sm:flex-row sm:items-start sm:p-7">
                      <Image width={320} height={480} sizes="142px"
                        src={item.posterSrc}
                        alt={item.movieTitle}
                        className="mx-auto h-[210px] w-[142px] shrink-0 rounded-[10px] border border-[#C6A36B]/25 object-cover sm:mx-0 sm:h-[204px] sm:w-[136px]"
                      />

                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`rounded-full px-3 py-0.5 font-sans text-[11px] font-semibold tracking-[0.08em] uppercase ${
                              isCancelled
                                ? "border border-[#E57373]/40 bg-[#650E24]/50 text-[#E57373]"
                                : isPast
                                  ? "border border-[#A39C94]/35 bg-[#141414] text-[#A39C94]"
                                  : "border border-[#C6A36B]/45 bg-[#C6A36B]/15 text-[#C6A36B]"
                            }`}
                          >
                            {isCancelled
                              ? "Cancelled"
                              : isPast
                                ? "Completed"
                                : "Confirmed"}
                          </span>
                        </div>

                        <h2 className="mt-2.5 font-serif text-[26px] font-semibold leading-[1.12] text-[#F4EEE4] sm:text-[32px]">
                          {item.movieTitle}
                        </h2>
                        <p className="mt-1.5 font-sans text-[14px] text-[#A39C94]">
                          {item.language} • {item.format}
                        </p>

                        <div className="mt-3.5 space-y-1.5 font-sans text-[14px] text-[#F4EEE4]/90">
                          <p className="flex items-center gap-2">
                            <Calendar className="h-4 w-4 shrink-0 text-[#A39C94]" />
                            <span>
                              {formatShowDate(item.screeningDate)} •{" "}
                              {formatShowTime(item.showtime)}
                            </span>
                          </p>
                          <p className="flex items-center gap-2">
                            <MapPin className="h-4 w-4 shrink-0 text-[#A39C94]" />
                            <span>
                              {item.auditoriumName}, {item.city}
                            </span>
                          </p>
                        </div>

                        <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-[#C6A36B]/20 pt-3.5 font-sans text-[13px]">
                          <div>
                            <span className="text-[#A39C94]">
                              {item.seatCategoryLabel}:{" "}
                            </span>
                            <span className="font-semibold text-[#F4EEE4]">
                              {item.seatCodes.join(", ")}
                            </span>
                          </div>
                          <div>
                            <span className="text-[#A39C94]">Tickets: </span>
                            <span className="font-semibold text-[#F4EEE4]">
                              {item.seatCodes.length}
                            </span>
                          </div>
                          <div>
                            <span className="text-[#A39C94]">Total: </span>
                            <span className="font-semibold text-[#C6A36B]">
                              {formatInrFromPaise(item.totalPaise)}
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Right Perforated Actions Stub */}
                    <div className="relative flex flex-col justify-between gap-3 border-t border-dashed border-[#C6A36B]/40 bg-[#120A0E]/65 p-5 lg:border-l lg:border-t-0 lg:p-6">
                      <span
                        aria-hidden="true"
                        className="hidden lg:block absolute -left-[12px] -top-[12px] h-[24px] w-[24px] rounded-full border border-[#C6A36B]/45 bg-[#080808]"
                      />
                      <span
                        aria-hidden="true"
                        className="hidden lg:block absolute -bottom-[12px] -left-[12px] h-[24px] w-[24px] rounded-full border border-[#C6A36B]/45 bg-[#080808]"
                      />

                      <div>
                        <p className="font-sans text-[10px] font-semibold tracking-[0.16em] text-[#A39C94] uppercase">
                          Booking ID
                        </p>
                        <p className="mt-0.5 font-mono text-[14px] font-semibold text-[#F4EEE4]">
                          {item.bookingRef}
                        </p>
                      </div>

                      <div className="flex flex-col gap-2">
                        {!isCancelled && (
                          <>
                            <button
                              type="button"
                              onClick={() => setViewingTicket(item)}
                              className="flex min-h-[42px] w-full cursor-pointer items-center justify-center rounded-[8px] bg-[#650E24] px-4 font-sans text-[13px] font-semibold text-[#F4EEE4] transition-colors hover:bg-[#7A132D]"
                            >
                              View Ticket
                            </button>

                            <button
                              type="button"
                              disabled={downloadingRef === item.bookingRef}
                              onClick={() => void handleDownload(item)}
                              className="flex min-h-[40px] w-full cursor-pointer items-center justify-center gap-2 rounded-[8px] border border-[#C6A36B]/45 bg-[#080808]/75 px-4 font-sans text-[12px] font-medium text-[#F4EEE4] transition-colors hover:border-[#C6A36B]"
                            >
                              {downloadingRef === item.bookingRef ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <Download className="h-3.5 w-3.5 text-[#C6A36B]" />
                              )}
                              <span>Download PDF</span>
                            </button>
                          </>
                        )}

                        {item.canCancel && (
                          <button
                            type="button"
                            onClick={() => setCancelTarget(item)}
                            className="cursor-pointer py-1 font-sans text-[12px] font-medium text-[#A39C94] underline underline-offset-4 transition-colors hover:text-[#E57373]"
                          >
                            Cancel Booking
                          </button>
                        )}

                        {isPast && (
                          <Link
                            href={`/movies/${encodeURIComponent(item.movieSlug)}/showtimes`}
                            className="flex min-h-[40px] w-full items-center justify-center rounded-[8px] border border-[#C6A36B]/45 px-4 font-sans text-[12px] font-medium text-[#C6A36B] transition-colors hover:bg-[#C6A36B]/10"
                          >
                            Book Again
                          </Link>
                        )}
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </main>

      {/* View Digital Ticket Modal (No payment animation replay) */}
      {viewingTicket && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-[#080808]/90 px-4 py-8 backdrop-blur-sm"
        >
          <div className="relative w-full max-w-[940px]">
            <button
              type="button"
              onClick={() => setViewingTicket(null)}
              aria-label="Close ticket preview"
              className="mb-3 ml-auto flex h-10 w-10 cursor-pointer items-center justify-center rounded-full border border-[#C6A36B]/40 bg-[#141414] text-[#F4EEE4] hover:border-[#C6A36B]"
            >
              <X className="h-4 w-4" />
            </button>

            <DigitalTicket ticket={viewingTicket} />

            <div className="mx-auto mt-6 flex max-w-[520px] flex-col gap-3 sm:flex-row">
              <button
                type="button"
                onClick={() => void handleDownload(viewingTicket)}
                className="flex h-[50px] flex-1 cursor-pointer items-center justify-center gap-2 rounded-[10px] bg-[#650E24] px-5 font-serif text-[17px] font-semibold text-[#F4EEE4] hover:bg-[#7A132D]"
              >
                <Download className="h-4 w-4" />
                <span>Download PDF</span>
              </button>
              <button
                type="button"
                onClick={() => void handleShare(viewingTicket)}
                className="flex h-[50px] flex-1 cursor-pointer items-center justify-center gap-2 rounded-[10px] border border-[#C6A36B]/55 bg-[#080808] px-5 font-serif text-[17px] font-semibold text-[#F4EEE4] hover:border-[#C6A36B]"
              >
                <Share2 className="h-4 w-4 text-[#C6A36B]" />
                <span>Share Ticket</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Cancel Booking Confirmation Modal */}
      {cancelTarget && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#080808]/85 px-4 backdrop-blur-sm"
        >
          <div className="w-full max-w-md rounded-[16px] border border-[#C6A36B]/40 bg-[#141414] p-7 shadow-2xl">
            <h2 className="font-serif text-[26px] font-semibold text-[#F4EEE4]">
              Cancel your booking?
            </h2>
            <div className="mt-4 space-y-1.5 rounded-[10px] border border-[#A39C94]/20 bg-[#080808]/60 p-4 font-sans text-[13px] text-[#A39C94]">
              <p className="font-semibold text-[#F4EEE4]">
                {cancelTarget.movieTitle}
              </p>
              <p>
                {formatShowDate(cancelTarget.screeningDate)} •{" "}
                {formatShowTime(cancelTarget.showtime)}
              </p>
              <p>Seats: {cancelTarget.seatCodes.join(", ")}</p>
              <p className="font-semibold text-[#C6A36B]">
                Amount: {formatInrFromPaise(cancelTarget.totalPaise)} (Demo)
              </p>
            </div>

            <div className="mt-6 flex gap-3">
              <button
                type="button"
                disabled={cancelling}
                onClick={() => setCancelTarget(null)}
                className="flex min-h-[46px] flex-1 cursor-pointer items-center justify-center rounded-[10px] border border-[#A39C94]/35 px-4 font-sans text-sm font-medium text-[#F4EEE4] hover:border-[#C6A36B]"
              >
                Keep Booking
              </button>
              <button
                type="button"
                disabled={cancelling}
                onClick={() => void handleConfirmCancel()}
                className="flex min-h-[46px] flex-1 cursor-pointer items-center justify-center rounded-[10px] bg-[#650E24] px-4 font-sans text-sm font-semibold text-[#F4EEE4] hover:bg-[#7A132D] disabled:opacity-60"
              >
                {cancelling ? "Cancelling…" : "Cancel Booking"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
