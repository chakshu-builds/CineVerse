"use client";

import { useHydrated } from "@/hooks/useHydrated";
import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Download, Loader2, Mail, Share2 } from "lucide-react";
import { CineVerseLogo } from "@/components/brand/CineVerseLogo";
import {
  downloadDemoTicketPdf,
  generateDemoTicketPdfBlob,
} from "@/features/tickets/ticketPdf";
import { deliverTicket } from "@/services/ticketEmail";
import {
  getLocalBookingByRef,
  updateLocalBookingEmail,
} from "@/services/bookingsService";
import type { ConfirmedTicketRecord } from "@/services/types";
import { DigitalTicket } from "./DigitalTicket";

const CONFETTI_PIECES = [
  { left: "24%", top: "14%", delay: "720ms", rot: "-24deg", w: 12, h: 5 },
  { left: "32%", top: "22%", delay: "820ms", rot: "38deg", w: 6, h: 6 },
  { left: "39%", top: "11%", delay: "760ms", rot: "-12deg", w: 10, h: 4 },
  { left: "61%", top: "12%", delay: "780ms", rot: "28deg", w: 12, h: 5 },
  { left: "69%", top: "21%", delay: "850ms", rot: "-35deg", w: 6, h: 6 },
  { left: "75%", top: "15%", delay: "740ms", rot: "18deg", w: 11, h: 4 },
  { left: "28%", top: "29%", delay: "920ms", rot: "45deg", w: 5, h: 5 },
  { left: "71%", top: "28%", delay: "900ms", rot: "-42deg", w: 5, h: 5 },
];

export function BookingSuccessView({ bookingId }: { bookingId: string }) {
  if (!useHydrated()) {
    return (
      <div className="flex min-h-[100dvh] items-center justify-center bg-[#080808] font-sans text-sm text-[#A39C94]">
        Loading your confirmed ticket…
      </div>
    );
  }

  return <BookingSuccessViewContent key={bookingId} bookingId={bookingId} />;
}

function BookingSuccessViewContent({ bookingId }: { bookingId: string }) {
  const [{ initialTicket, error }] = useState(() => {
    try {
      const found = getLocalBookingByRef(bookingId);
      return found && found.status !== "CANCELLED"
        ? { initialTicket: found, error: null }
        : { initialTicket: null, error: "Confirmed booking not found." };
    } catch {
      return { initialTicket: null, error: "Unable to load your confirmed booking." };
    }
  });
  const [ticket, setTicket] = useState<ConfirmedTicketRecord | null>(initialTicket);
  const [downloading, setDownloading] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [shareNote, setShareNote] = useState<string | null>(null);
  const [emailStatus, setEmailStatus] = useState<"idle" | "sending" | "sent" | "error">("sending");
  const [emailNote, setEmailNote] = useState<string | null>(null);
  const [fallbackEmail, setFallbackEmail] = useState("");
  const [stageReady, setStageReady] = useState(false);

  const sendTicketEmail = React.useCallback(
    async (t: ConfirmedTicketRecord, resend = false, signal?: AbortSignal) => {
      const result = await deliverTicket(t, resend);
      if (signal?.aborted) return;
      setEmailStatus(result.ok ? "sent" : "error");
      setEmailNote(result.ok ? `E-ticket sent to ${t.customerEmail}` : result.error);
    },
    []
  );

  useEffect(() => {
    if (!initialTicket) return;
    const controller = new AbortController();
    const frame = requestAnimationFrame(() => {
      setStageReady(true);
      void sendTicketEmail(initialTicket, false, controller.signal);
    });
    return () => {
      controller.abort();
      cancelAnimationFrame(frame);
    };
  }, [initialTicket, sendTicketEmail]);

  const resendTicket = (record: ConfirmedTicketRecord) => {
    setEmailStatus("sending");
    setEmailNote(null);
    void sendTicketEmail(record, true);
  };

  const handleDownloadPdf = async () => {
    if (!ticket || downloading) return;
    setDownloading(true);
    try {
      await downloadDemoTicketPdf(ticket);
    } finally {
      setDownloading(false);
    }
  };

  const handleShare = async () => {
    if (!ticket || sharing) return;
    setSharing(true);
    setShareNote(null);
    try {
      const { blob, filename } = await generateDemoTicketPdfBlob(ticket);
      const file = new File([blob], filename, { type: "application/pdf" });

      if (
        typeof navigator !== "undefined" &&
        typeof navigator.share === "function" &&
        typeof navigator.canShare === "function" &&
        navigator.canShare({ files: [file] })
      ) {
        await navigator.share({
          title: `CineVerse Ticket — ${ticket.movieTitle}`,
          text: `${ticket.movieTitle} • ${ticket.auditoriumName} • Seats ${ticket.seatCodes.join(", ")} (Demo Ticket ${ticket.bookingRef})`,
          files: [file],
        });
      } else if (
        typeof navigator !== "undefined" &&
        typeof navigator.share === "function"
      ) {
        await navigator.share({
          title: `CineVerse Ticket — ${ticket.movieTitle}`,
          text: `${ticket.movieTitle} • ${ticket.auditoriumName} • Seats ${ticket.seatCodes.join(", ")} • Ref: ${ticket.bookingRef} (Demo Ticket — Not Valid For Admission)`,
        });
      } else {
        await downloadDemoTicketPdf(ticket);
        setShareNote("Ticket PDF downloaded for sharing.");
      }
    } catch {
      // User cancelled share or browser blocked; ignore silently
    } finally {
      setSharing(false);
    }
  };

  if (error || !ticket) {
    return (
      <div className="flex min-h-[100dvh] flex-col items-center justify-center bg-[#080808] px-6 text-center text-[#F4EEE4]">
        <CineVerseLogo compact />
        <h1 className="mt-8 font-serif text-3xl font-semibold">
          Booking Not Available
        </h1>
        <p className="mt-2 max-w-md font-sans text-sm text-[#A39C94]">
          {error || "We could not find a confirmed booking for this reference."}
        </p>
        <Link
          href="/"
          className="mt-6 inline-flex min-h-[48px] items-center rounded-[10px] bg-[#650E24] px-6 font-sans text-sm font-medium text-[#F4EEE4]"
        >
          Back to home
        </Link>
      </div>
    );
  }

  const singleSeat = ticket.seatCodes.length === 1;

  return (
    <div
      className="relative flex min-h-[100dvh] flex-col overflow-x-hidden bg-[#080808] text-[#F4EEE4] [@media(min-width:1024px)_and_(min-height:850px)]:h-[100dvh] [@media(min-width:1024px)_and_(min-height:850px)]:overflow-hidden"
      style={{
        backgroundImage:
          "radial-gradient(circle at 50% 24%, rgba(101, 14, 36, 0.36) 0%, rgba(8, 8, 8, 0) 62%)",
      }}
    >
      {/* Top Header: Frosted Glass */}
      <header className="shrink-0 border-b border-white/10 bg-[#080808]/45 backdrop-blur-xl">
        <div className="mx-auto flex h-[54px] max-w-[1260px] items-center justify-between gap-3 px-4 sm:px-6 lg:px-10">
          <CineVerseLogo compact />
        </div>
      </header>

      {/* Main Confirmation + Digital Ticket */}
      <main className="relative mx-auto flex w-full max-w-[1040px] flex-1 flex-col items-center justify-center px-4 py-3 sm:px-6">
        {/* Restrained Champagne-Gold Confetti */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-[260px] overflow-hidden"
        >
          {CONFETTI_PIECES.map((c, idx) => (
            <span
              key={idx}
              style={{
                left: c.left,
                top: c.top,
                width: `${c.w}px`,
                height: `${c.h}px`,
                transform: `rotate(${c.rot})`,
                transitionDelay: c.delay,
              }}
              className={`absolute rounded-[2px] bg-[#C6A36B] transition-all duration-700 motion-reduce:transition-none ${
                stageReady ? "translate-y-3 opacity-80" : "-translate-y-4 opacity-0"
              }`}
            />
          ))}
        </div>

        {/* Animated Double-Ring Golden Checkmark */}
        <div
          className={`relative flex h-16 w-16 items-center justify-center rounded-full border border-[#C6A36B]/45 p-1.5 transition-all duration-500 motion-reduce:transition-none ${
            stageReady ? "scale-100 opacity-100" : "scale-90 opacity-0"
          }`}
        >
          <svg
            viewBox="0 0 64 64"
            className="h-full w-full"
            aria-hidden="true"
          >
            <circle
              cx="32"
              cy="32"
              r="28"
              fill="rgba(198,163,107,0.08)"
              stroke="#C6A36B"
              strokeWidth="2.2"
              strokeDasharray="176"
              strokeDashoffset={stageReady ? "0" : "176"}
              className="transition-[stroke-dashoffset] duration-700 ease-out motion-reduce:transition-none"
            />
            <path
              d="M20 33 L28 41 L44 24"
              fill="none"
              stroke="#C6A36B"
              strokeWidth="3.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeDasharray="40"
              strokeDashoffset={stageReady ? "0" : "40"}
              style={{ transitionDelay: "350ms" }}
              className="transition-[stroke-dashoffset] duration-500 ease-out motion-reduce:transition-none"
            />
          </svg>
        </div>

        {/* Heading & Demo Subtitle */}
        <h1
          style={{ transitionDelay: "550ms" }}
          className={`mt-3 text-center font-serif text-[32px] font-semibold leading-[1.08] text-[#F4EEE4] transition-all duration-500 motion-reduce:transition-none sm:text-[42px] ${
            stageReady ? "translate-y-0 opacity-100" : "translate-y-3 opacity-0"
          }`}
        >
          {singleSeat ? "Your seat is confirmed!" : "Your seats are confirmed!"}
        </h1>
        <p
          style={{ transitionDelay: "650ms" }}
          className={`mt-1.5 text-center font-sans text-[13.5px] text-[#C6A36B] transition-opacity duration-500 motion-reduce:transition-none ${
            stageReady ? "opacity-100" : "opacity-0"
          }`}
        >
          Simulation only. No charge or valid cinema admission.
        </p>

        {/* Premium Digital Cinema Ticket */}
        <div
          style={{ transitionDelay: "780ms" }}
          className={`mt-5 w-full transition-all duration-700 ease-out motion-reduce:transition-none ${
            stageReady
              ? "translate-y-0 scale-100 opacity-100"
              : "translate-y-5 scale-[0.98] opacity-0"
          }`}
        >
          <DigitalTicket ticket={ticket} />
        </div>

        {/* Download PDF, Resend Ticket & Share Ticket Actions */}
        <div
          style={{ transitionDelay: "980ms" }}
          className={`mt-5 flex w-full max-w-[660px] flex-col gap-3 transition-opacity duration-500 motion-reduce:transition-none sm:flex-row ${
            stageReady ? "opacity-100" : "opacity-0"
          }`}
        >
          <button
            type="button"
            disabled={downloading}
            onClick={() => void handleDownloadPdf()}
            className="flex h-[50px] flex-1 cursor-pointer items-center justify-center gap-2 rounded-[10px] bg-[#650E24] px-5 font-serif text-[17px] font-semibold text-[#F4EEE4] transition-colors hover:bg-[#7A132D] disabled:opacity-60"
          >
            {downloading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Download className="h-4 w-4" />
            )}
            <span>{downloading ? "Generating PDF…" : "Download PDF"}</span>
          </button>

          <button
            type="button"
            disabled={emailStatus === "sending" || !ticket.customerEmail}
            onClick={() => resendTicket(ticket)}
            className="flex h-[50px] flex-1 cursor-pointer items-center justify-center gap-2 rounded-[10px] border border-[#C6A36B]/55 bg-[#080808] px-5 font-serif text-[17px] font-semibold text-[#F4EEE4] transition-colors hover:border-[#C6A36B] hover:bg-[#141414] disabled:opacity-60"
          >
            {emailStatus === "sending" ? (
              <Loader2 className="h-4 w-4 animate-spin text-[#C6A36B]" />
            ) : (
              <Mail className="h-4 w-4 text-[#C6A36B]" />
            )}
            <span>
              {emailStatus === "sending" ? "Sending…" : "Resend ticket"}
            </span>
          </button>

          <button
            type="button"
            disabled={sharing}
            onClick={() => void handleShare()}
            className="flex h-[50px] flex-1 cursor-pointer items-center justify-center gap-2 rounded-[10px] border border-[#C6A36B]/55 bg-[#080808] px-5 font-serif text-[17px] font-semibold text-[#F4EEE4] transition-colors hover:border-[#C6A36B] hover:bg-[#141414] disabled:opacity-60"
          >
            <Share2 className="h-4 w-4 text-[#C6A36B]" />
            <span>{sharing ? "Preparing…" : "Share ticket"}</span>
          </button>
        </div>

        {!ticket.customerEmail && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const clean = fallbackEmail.trim();
              if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean)) {
                setEmailStatus("error");
                setEmailNote("Please enter a valid email address.");
                return;
              }
              updateLocalBookingEmail(ticket.bookingRef, clean);
              const updated = { ...ticket, customerEmail: clean };
              setTicket(updated);
              resendTicket(updated);
            }}
            className="mt-3 flex w-full max-w-[460px] items-center gap-2"
          >
            <input
              type="email"
              value={fallbackEmail}
              onChange={(e) => setFallbackEmail(e.target.value)}
              placeholder="Enter email to receive your e-ticket"
              className="h-9 flex-1 rounded-[8px] border border-[#C6A36B]/40 bg-[#141414] px-3 font-sans text-xs text-[#F4EEE4] placeholder-[#A39C94] outline-none focus:border-[#C6A36B]"
            />
            <button
              type="submit"
              disabled={emailStatus === "sending"}
              className="h-9 cursor-pointer rounded-[8px] bg-[#650E24] px-3.5 font-sans text-xs font-semibold text-[#F4EEE4] hover:bg-[#7A132D] disabled:opacity-60"
            >
              Send
            </button>
          </form>
        )}

        {(emailNote || shareNote) && (
          <p className="mt-2 text-center font-sans text-xs text-[#C6A36B]">
            {emailNote || shareNote}
          </p>
        )}

        <Link
          href="/"
          className="mt-4 font-sans text-[13.5px] font-medium text-[#C6A36B] underline underline-offset-4 transition-colors hover:text-[#F4EEE4]"
        >
          Back to home
        </Link>
      </main>
    </div>
  );
}
