"use client";

import React, { useMemo } from "react";
import {
  EnrichedSeat,
  SEAT_CATEGORY_PRICING,
} from "@/data/bookingConfig";

interface AccessibleSeatMapProps {
  seats: EnrichedSeat[];
  selectedSeatIds: string[];
  bookedSeatIds: Set<string>;
  heldSeatIds: Set<string>;
  onSelectSeat: (seatId: string) => void;
  onFocusSeat: (seatId: string) => void;
}

const ROW_ORDER = ["B2", "B1", "R2", "R1", "I", "H", "G", "F", "E", "D", "C", "B", "A"];

export function AccessibleSeatMap({
  seats,
  selectedSeatIds,
  bookedSeatIds,
  heldSeatIds,
  onSelectSeat,
  onFocusSeat,
}: AccessibleSeatMapProps) {
  const selectedSet = useMemo(() => new Set(selectedSeatIds), [selectedSeatIds]);

  const rows = useMemo(() => {
    const grouped = new Map<string, EnrichedSeat[]>();
    for (const s of seats) {
      const list = grouped.get(s.row) ?? [];
      list.push(s);
      grouped.set(s.row, list);
    }
    return ROW_ORDER.filter((r) => grouped.has(r)).map((rowName) => {
      const rowSeats = [...(grouped.get(rowName) ?? [])].sort(
        (a, b) => a.seat_number - b.seat_number
      );
      const first = rowSeats[0];
      const tierLabel =
        rowName === "R2"
          ? "VIP Lounge & Royal Sofa (₹799–₹999)"
          : `${first.categoryLabel} (₹${first.price})`;
      return {
        rowName,
        deck: first.deck,
        tierLabel,
        seats: rowSeats,
      };
    });
  }, [seats]);

  return (
    <div className="mx-auto flex h-full w-full max-w-4xl flex-col overflow-y-auto overscroll-contain px-4 py-6 sm:px-8">
      {/* Screen Orientation Indicator */}
      <div className="mb-6 text-center">
        <div className="mx-auto h-1.5 w-3/4 max-w-md rounded-full bg-gradient-to-r from-transparent via-[#72132F] to-transparent" />
        <p className="mt-2 text-[10px] font-medium tracking-[0.26em] text-[#C9B9BE] uppercase">
          Cinema Screen · 250 Seats Synchronized View
        </p>
      </div>

      <div className="space-y-2.5">
        {rows.map((row) => (
          <div
            key={row.rowName}
            className="flex flex-col gap-1.5 rounded-lg bg-[#160D12]/80 px-3 py-2 sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="flex items-center gap-2.5 sm:w-56 sm:shrink-0">
              <span className="inline-flex h-6 w-8 items-center justify-center rounded bg-[#350B1B] font-mono text-[11px] font-semibold text-[#F7F3EE]">
                {row.rowName}
              </span>
              <span className="text-[11px] text-[#C9B9BE]">{row.tierLabel}</span>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-1.5">
              {row.seats.map((seat) => {
                const isSelected = selectedSet.has(seat.id);
                const isBooked = bookedSeatIds.has(seat.id);
                const isHeld = heldSeatIds.has(seat.id);
                const isSofa = seat.detailedCategory === "ROYAL_SOFA";
                const isVip = seat.detailedCategory === "VIP_LOUNGE";

                let btnClass =
                  "border-[#72132F]/60 bg-[#350B1B]/70 text-[#F7F3EE] hover:border-[#F7F3EE] hover:bg-[#72132F]";
                if (isSelected) {
                  btnClass =
                    "border-[#F7F3EE] bg-[#A62D4D] text-[#F7F3EE] font-semibold";
                } else if (isBooked) {
                  btnClass =
                    "border-[#2a2427] bg-[#1e1a1c] text-[#C9B9BE]/30 cursor-not-allowed";
                } else if (isHeld) {
                  btnClass =
                    "border-[#C9B9BE]/40 bg-[#4b383f] text-[#C9B9BE] cursor-not-allowed";
                } else if (isVip) {
                  btnClass =
                    "border-[#A62D4D] bg-[#4b1022] text-[#F7F3EE] hover:bg-[#72132F]";
                }

                return (
                  <button
                    key={seat.id}
                    type="button"
                    disabled={isBooked || isHeld}
                    onClick={() => onSelectSeat(seat.id)}
                    onFocus={(event) => {
                      if (event.currentTarget.matches(":focus-visible")) onFocusSeat(seat.id);
                    }}
                    aria-pressed={isSelected}
                    aria-label={`${seat.displayCode}, ${seat.categoryLabel}${
                      seat.sofaPairLabel ? `, ${seat.sofaPairLabel}` : ""
                    }, ₹${SEAT_CATEGORY_PRICING[seat.detailedCategory].price}, ${
                      isBooked ? "Booked" : isHeld ? "Held" : isSelected ? "Selected" : "Available"
                    }`}
                    title={`${seat.displayCode} · ${seat.categoryLabel} · ₹${seat.price}`}
                    className={`h-7 rounded border font-mono text-[10px] transition-colors focus:outline-none focus-visible:ring-1 focus-visible:ring-[#F7F3EE] ${
                      isSofa ? "w-9" : isVip ? "w-10" : "w-7"
                    } ${btnClass}`}
                  >
                    {seat.seat_number}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
