"use client";

import React from "react";
import Link from "next/link";
import {
  ArrowLeft,
  ArrowRight,
  Clock,
  Eye,
  Maximize2,
  Minimize2,
  X,
} from "lucide-react";
import { CineVerseLogo } from "@/components/brand/CineVerseLogo";

export interface OverlaySeat {
  id: string;
  category: string;
  price: number;
  booked: boolean;
}

export function AuditoriumNavbar({
  backHref,
  movieTitle,
  auditoriumLabel,
  isFullscreen,
  onToggleFullscreen,
}: {
  backHref: string;
  movieTitle: string;
  auditoriumLabel: string;
  isFullscreen: boolean;
  onToggleFullscreen: () => void;
}) {
  return (
    <header className="pointer-events-auto absolute inset-x-0 top-[env(safe-area-inset-top)] z-20 flex h-[64px] items-center justify-between border-b border-white/10 bg-[#080808]/65 px-4 backdrop-blur-xl sm:px-6">
      <div className="flex min-w-0 items-center gap-3.5 sm:gap-4">
        <Link
          href={backHref}
          aria-label="Back to showtimes"
          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-white/15 bg-white/5 text-[#F4EEE4] transition-colors duration-[250ms] hover:border-[#C6A36B]/70 hover:text-[#C6A36B]"
        >
          <ArrowLeft size={16} strokeWidth={1.75} />
        </Link>
        <div className="shrink-0">
          <CineVerseLogo compact />
        </div>
        <span className="hidden h-7 w-px shrink-0 bg-white/20 sm:block" />
        <div className="min-w-0">
          <p className="truncate font-display text-[20px] leading-tight font-medium text-[#F4EEE4] sm:text-[22px]">
            {movieTitle}
          </p>
          <p className="truncate font-sans text-[11.5px] font-medium text-[#C6A36B]">
            {auditoriumLabel}
          </p>
        </div>
      </div>

      <button
        type="button"
        onClick={onToggleFullscreen}
        aria-label={isFullscreen ? "Exit fullscreen" : "Enter fullscreen"}
        className="inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-[10px] border border-white/15 bg-white/5 text-[#F4EEE4] transition-colors duration-[250ms] hover:border-[#C6A36B]/70 hover:text-[#C6A36B]"
      >
        {isFullscreen ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
      </button>
    </header>
  );
}

export function SeatSelectionCard({
  seat,
  isSelected,
  inPov,
  onClose,
  onTogglePov,
  onToggleSelect,
}: {
  seat: OverlaySeat;
  isSelected: boolean;
  inPov: boolean;
  onClose: () => void;
  onTogglePov: () => void;
  onToggleSelect: () => void;
}) {
  return (
    <div className="pointer-events-auto absolute top-[calc(82px+env(safe-area-inset-top))] right-4 z-20 w-[min(264px,calc(100%-32px))] rounded-[18px] border border-[#C6A36B]/45 bg-[#080808]/72 max-h-[max(120px,calc(100dvh-160px-env(safe-area-inset-top)))] overflow-y-auto p-4 shadow-[0_18px_48px_rgba(0,0,0,0.68)] backdrop-blur-md transition-[opacity,transform] duration-[250ms] sm:backdrop-blur-[24px] sm:right-6">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="font-sans text-[12px] font-medium text-[#C6A36B]">
            {seat.category} · ₹{seat.price}
            {seat.booked ? " · Unavailable" : ""}
          </p>
          <h3 className="mt-0.5 font-display text-[28px] leading-none font-medium text-[#F4EEE4]">
            Seat {seat.id}
          </h3>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close seat card"
          className="cursor-pointer rounded-full p-1 text-[#F4EEE4]/70 transition-colors duration-[250ms] hover:bg-white/10 hover:text-[#F4EEE4]"
        >
          <X size={15} />
        </button>
      </div>

      <div className="mt-4 flex items-center gap-2.5">
        <button
          type="button"
          onClick={onTogglePov}
          className="inline-flex h-9 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-[8px] border border-white/25 bg-white/5 px-2.5 font-sans text-[12px] font-medium text-[#F4EEE4] transition-colors duration-[250ms] hover:border-[#C6A36B]"
        >
          <Eye size={14} strokeWidth={1.75} />
          <span className="truncate">{inPov ? "Return to Theatre" : "Preview View"}</span>
        </button>
        <button
          type="button"
          disabled={seat.booked}
          onClick={onToggleSelect}
          className="inline-flex h-9 min-w-[92px] cursor-pointer items-center justify-center rounded-[8px] bg-[#650E24] px-3 font-sans text-[12px] font-semibold text-[#F4EEE4] transition-colors duration-[250ms] hover:bg-[#7D1430] disabled:cursor-not-allowed disabled:opacity-40"
        >
          {seat.booked ? "Unavailable" : isSelected ? "Deselect" : "Select Seat"}
        </button>
      </div>
    </div>
  );
}

export function BookingDock({
  selectedSeats,
  holdSeconds,
  totalRupees,
  onRemoveSeat,
  onProceed,
  openingCheckout,
  onProceedIntent,
}: {
  selectedSeats: OverlaySeat[];
  holdSeconds: number;
  totalRupees: number;
  onRemoveSeat: (id: string) => void;
  onProceed: () => void;
  openingCheckout: boolean;
  onProceedIntent: () => void;
}) {
  if (selectedSeats.length === 0) return null;
  const mins = String(Math.floor(holdSeconds / 60)).padStart(2, "0");
  const secs = String(holdSeconds % 60).padStart(2, "0");

  return (
    <div className="pointer-events-auto absolute bottom-[max(1.5rem,env(safe-area-inset-bottom))] left-1/2 z-20 flex w-[calc(100%-24px)] max-w-[780px] -translate-x-1/2 flex-wrap items-center justify-between gap-3 rounded-[16px] border border-[#C6A36B]/45 bg-[#080808]/78 px-4 py-3 shadow-[0_20px_54px_rgba(0,0,0,0.72)] backdrop-blur-md transition-[opacity,transform] duration-[250ms] sm:backdrop-blur-[24px] sm:flex-nowrap sm:px-5">
      <div className="flex flex-wrap items-center gap-2">
        {selectedSeats.map((s) => (
          <button
            key={s.id}
            type="button"
            onClick={() => onRemoveSeat(s.id)}
            title={`Remove Seat ${s.id}`}
            className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-[8px] border border-white/25 bg-white/5 px-2.5 font-sans text-[12px] font-medium text-[#F4EEE4] transition-colors duration-[250ms] hover:border-[#C6A36B] hover:bg-[#650E24]/60"
          >
            <span>{s.id}</span>
            <X size={11} className="opacity-80" />
          </button>
        ))}

        <span className="ml-1 font-sans text-[13px] font-medium text-[#F4EEE4]/90">
          {selectedSeats.length}{" "}
          {selectedSeats.length === 1 ? "ticket" : "tickets"}
        </span>

        <span className="ml-1 inline-flex items-center gap-1.5 font-mono text-[13px] font-semibold text-[#C6A36B]">
          <Clock size={14} strokeWidth={1.75} />
          <span>
            {mins}:{secs}
          </span>
        </span>
      </div>

      <div className="flex w-full items-center justify-between gap-4 sm:w-auto sm:justify-end">
        <span className="hidden h-8 w-px bg-white/20 sm:block" />
        <div className="leading-tight">
          <p className="font-sans text-[10.5px] font-medium text-[#F4EEE4]/70">
            Total Payable
          </p>
          <p className="font-sans text-[20px] font-bold text-[#C6A36B]">
            ₹{totalRupees}
          </p>
        </div>

        <button
          type="button"
          disabled={openingCheckout || holdSeconds <= 0}
          aria-busy={openingCheckout}
          onPointerEnter={onProceedIntent}
          onFocus={onProceedIntent}
          onClick={onProceed}
          className="inline-flex h-10 shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-[9px] bg-[#650E24] px-5 font-sans text-[13px] font-semibold text-[#F4EEE4] transition-colors duration-[250ms] hover:bg-[#7D1430]"
        >
          <span>{openingCheckout ? "Opening booking…" : "Proceed to Booking"}</span>
          <ArrowRight size={14} strokeWidth={2} />
        </button>
      </div>
    </div>
  );
}
