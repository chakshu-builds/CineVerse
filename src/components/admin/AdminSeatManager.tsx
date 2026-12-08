"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Ban, Check, DollarSign, LockOpen } from "lucide-react";

interface AdminSeatRow {
  id: string;
  seatId: string;
  displayCode: string;
  row: string;
  seatNumber: number;
  detailedCategory: string;
  deck: string;
  sofaPairLabel: string | null;
  pricePaise: number;
  status: "AVAILABLE" | "HELD" | "BOOKED" | "BLOCKED";
  holdExpiresAt: string | null;
}

interface ScreeningOption {
  id: string;
  movieTitle: string;
  screeningDate: string;
  showtime: string;
  auditoriumName: string;
}

const CATEGORIES = [
  "CLASSIC",
  "PRIME",
  "BALCONY",
  "ROYAL_RECLINER",
  "ROYAL_SOFA",
  "VIP_LOUNGE",
] as const;

export function AdminSeatManager({
  screenings,
  canEdit,
}: {
  screenings: ScreeningOption[];
  canEdit: boolean;
}) {
  const [screeningId, setScreeningId] = useState(screenings[0]?.id ?? "");
  const [seats, setSeats] = useState<AdminSeatRow[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [pricingJson, setPricingJson] = useState<Record<string, number>>({});
  const [priceCategory, setPriceCategory] = useState<string>("PRIME");
  const [priceInr, setPriceInr] = useState("399");
  const [loading, setLoading] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const loadSeats = useCallback(async (id: string) => {
    if (!id) return;
    setLoading(true);
    try {
      const res = await fetch(`/api/admin/seats?screeningId=${encodeURIComponent(id)}`);
      if (!res.ok) return;
      const json = await res.json();
      setSeats(json.seats ?? []);
      setPricingJson(json.screening?.pricingPaiseJson ?? {});
      setSelectedIds([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!screeningId) return;
    let active = true;
    fetch(`/api/admin/seats?screeningId=${encodeURIComponent(screeningId)}`)
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (!active || !json) return;
        setSeats(json.seats ?? []);
        const pj = (json.screening?.pricingPaiseJson ?? {}) as Record<string, number>;
        setPricingJson(pj);
        if (typeof pj[priceCategory] === "number") {
          setPriceInr(String(Math.round(pj[priceCategory] / 100)));
        }
        setSelectedIds([]);
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [screeningId, priceCategory]);

  const rowsGrouped = useMemo(() => {
    const map = new Map<string, AdminSeatRow[]>();
    for (const s of seats) {
      const key = `${s.deck.toUpperCase()} · Row ${s.row}`;
      const list = map.get(key) ?? [];
      list.push(s);
      map.set(key, list);
    }
    return Array.from(map.entries());
  }, [seats]);

  const toggleSelect = (seatId: string) => {
    setSelectedIds((prev) =>
      prev.includes(seatId) ? prev.filter((x) => x !== seatId) : [...prev, seatId]
    );
  };

  const handleSeatAction = async (action: "block" | "unblock") => {
    if (selectedIds.length === 0) return;
    setFeedback(null);
    const res = await fetch("/api/admin/seats", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action, screeningId, seatIds: selectedIds }),
    });
    const json = await res.json();
    if (!res.ok) {
      setFeedback(json.error ?? "Seat update failed.");
    } else {
      setFeedback(
        `${action === "block" ? "Blocked" : "Unblocked"} ${json.affected} seat(s).`
      );
      await loadSeats(screeningId);
    }
  };

  const handlePriceUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    const paise = Math.round(Number(priceInr) * 100);
    const res = await fetch("/api/admin/seats", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "update_pricing",
        screeningId,
        category: priceCategory,
        pricePaise: paise,
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      setFeedback(json.error ?? "Unable to update pricing.");
    } else {
      setFeedback(
        `Updated ${priceCategory} to ₹${Math.round(paise / 100)} (${json.updatedCount} available seats updated).`
      );
      await loadSeats(screeningId);
    }
  };

  const counts = useMemo(() => {
    const c = { AVAILABLE: 0, HELD: 0, BOOKED: 0, BLOCKED: 0 };
    for (const s of seats) c[s.status] += 1;
    return c;
  }, [seats]);

  return (
    <div className="space-y-6">
      {/* Controls Bar */}
      <div className="grid gap-4 rounded-lg border border-[#F7F3EE]/12 bg-[#120B0E] p-5 lg:grid-cols-3">
        <div>
          <label className="block text-[11px] font-semibold tracking-[0.14em] text-[#C9B9BE] uppercase">
            Screening Layout (250 Seats)
          </label>
          <select
            value={screeningId}
            onChange={(e) => setScreeningId(e.target.value)}
            className="mt-1.5 w-full rounded-md border border-[#F7F3EE]/15 bg-[#0D090B] px-3 py-2.5 text-xs text-[#F7F3EE]"
          >
            {screenings.map((s) => (
              <option key={s.id} value={s.id}>
                {s.movieTitle} · {s.screeningDate} {s.showtime} ({s.auditoriumName})
              </option>
            ))}
          </select>
        </div>

        <form onSubmit={handlePriceUpdate} className="flex items-end gap-2">
          <div className="flex-1">
            <label className="block text-[11px] font-semibold tracking-[0.14em] text-[#C9B9BE] uppercase">
              Category Price (INR)
            </label>
            <div className="mt-1.5 flex gap-2">
              <select
                value={priceCategory}
                onChange={(e) => {
                  const nextCat = e.target.value;
                  setPriceCategory(nextCat);
                  if (typeof pricingJson[nextCat] === "number") {
                    setPriceInr(String(Math.round(pricingJson[nextCat] / 100)));
                  }
                }}
                className="rounded-md border border-[#F7F3EE]/15 bg-[#0D090B] px-2.5 py-2 text-xs text-[#F7F3EE]"
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
              <input
                type="number"
                min={50}
                max={5000}
                value={priceInr}
                onChange={(e) => setPriceInr(e.target.value)}
                disabled={!canEdit}
                className="w-24 rounded-md border border-[#F7F3EE]/15 bg-[#0D090B] px-2.5 py-2 text-xs text-[#F7F3EE]"
              />
            </div>
          </div>
          {canEdit && (
            <button
              type="submit"
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-md bg-[#72132F] px-3.5 py-2 text-xs font-semibold tracking-[0.1em] text-[#F7F3EE] uppercase hover:bg-[#8C193B]"
            >
              <DollarSign className="h-3.5 w-3.5" />
              <span>Set</span>
            </button>
          )}
        </form>

        <div className="flex flex-wrap items-end justify-end gap-2">
          {canEdit && (
            <>
              <button
                type="button"
                disabled={selectedIds.length === 0}
                onClick={() => handleSeatAction("block")}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-[#72132F] bg-[#350B1B]/70 px-3.5 py-2 text-xs font-semibold tracking-[0.1em] text-[#F7F3EE] uppercase disabled:opacity-40"
              >
                <Ban className="h-3.5 w-3.5" />
                <span>Block ({selectedIds.length})</span>
              </button>
              <button
                type="button"
                disabled={selectedIds.length === 0}
                onClick={() => handleSeatAction("unblock")}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-[#F7F3EE]/20 px-3.5 py-2 text-xs font-semibold tracking-[0.1em] text-[#F7F3EE] uppercase disabled:opacity-40"
              >
                <LockOpen className="h-3.5 w-3.5" />
                <span>Unblock</span>
              </button>
            </>
          )}
        </div>
      </div>

      {feedback && (
        <div className="rounded-md border border-[#F7F3EE]/15 bg-[#120B0E] px-4 py-2.5 text-xs text-[#C87890]">
          {feedback}
        </div>
      )}

      {/* Legend */}
      <div className="flex flex-wrap items-center gap-5 text-xs text-[#C9B9BE]">
        <span>Available: {counts.AVAILABLE}</span>
        <span>Held: {counts.HELD}</span>
        <span>Booked: {counts.BOOKED}</span>
        <span>Blocked: {counts.BLOCKED}</span>
      </div>

      {/* 2D Seat Grid */}
      <div className="max-h-[520px] space-y-3 overflow-y-auto rounded-lg border border-[#F7F3EE]/12 bg-[#120B0E] p-5">
        {loading ? (
          <p className="text-xs text-[#C9B9BE]">Loading 250 seats...</p>
        ) : (
          rowsGrouped.map(([rowLabel, rowSeats]) => (
            <div key={rowLabel} className="flex flex-wrap items-center gap-2">
              <span className="w-36 shrink-0 text-[11px] font-semibold tracking-[0.08em] text-[#C9B9BE] uppercase">
                {rowLabel}
              </span>
              <div className="flex flex-wrap gap-1.5">
                {rowSeats.map((s) => {
                  const isSelected = selectedIds.includes(s.seatId);
                  const baseClass =
                    s.status === "BOOKED"
                      ? "border-[#F7F3EE]/10 bg-[#25171D] text-[#C9B9BE]/40 cursor-not-allowed"
                      : s.status === "HELD"
                      ? "border-amber-600/60 bg-amber-950/50 text-amber-300 cursor-not-allowed"
                      : s.status === "BLOCKED"
                      ? "border-zinc-500 bg-zinc-800 text-zinc-300"
                      : "border-[#72132F]/60 bg-[#350B1B]/60 text-[#F7F3EE] hover:border-[#F7F3EE]";

                  return (
                    <button
                      key={s.id}
                      type="button"
                      disabled={s.status === "BOOKED" || s.status === "HELD"}
                      onClick={() => toggleSelect(s.seatId)}
                      title={`${s.displayCode} · ${s.detailedCategory} · ₹${Math.round(s.pricePaise / 100)} · ${s.status}`}
                      className={`inline-flex h-7 min-w-[2.2rem] cursor-pointer items-center justify-center rounded border px-1.5 font-mono text-[10px] ${baseClass} ${
                        isSelected ? "ring-2 ring-[#F7F3EE]" : ""
                      }`}
                    >
                      {isSelected && <Check className="mr-0.5 h-2.5 w-2.5" />}
                      {s.displayCode}
                    </button>
                  );
                })}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
