"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Calendar, Clock, Film, Globe, Users, X } from "lucide-react";
import type { FeaturedMovie } from "@/data/featuredMovies";

export interface ApiScreening {
  id: string;
  movieId: string;
  movieTitle: string;
  auditoriumId: string;
  auditoriumName: string;
  chain: string;
  experience: string;
  totalSeats: number;
  availableSeats: number;
  screeningDate: string;
  showtime: string;
  language: string;
  isDemo: boolean;
}

interface ScreeningSelectionModalProps {
  movie: FeaturedMovie | null;
  onClose: () => void;
}

function formatDateLabel(isoDate: string): { day: string; date: string } {
  const dt = new Date(`${isoDate}T12:00:00`);
  if (Number.isNaN(dt.getTime())) return { day: isoDate, date: "" };
  const today = new Date();
  const todayIso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
  return {
    day: isoDate === todayIso ? "Today" : new Intl.DateTimeFormat("en-US", { weekday: "short" }).format(dt),
    date: new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric" }).format(dt),
  };
}

export function ScreeningSelectionModal({
  movie,
  onClose,
}: ScreeningSelectionModalProps) {
  const router = useRouter();
  const [screenings, setScreenings] = useState<ApiScreening[]>([]);
  const [loading, setLoading] = useState(() => Boolean(movie));
  const [error, setError] = useState<string | null>(null);

  const [selectedDate, setSelectedDate] = useState<string>("");
  const [selectedScreeningId, setSelectedScreeningId] = useState<string>("");
  const [selectedLanguage, setSelectedLanguage] = useState<string>("");
  const [guests, setGuests] = useState<number>(2);

  useEffect(() => {
    if (!movie) return;
    let cancelled = false;

    fetch(`/api/screenings?movieId=${encodeURIComponent(movie.id)}`)
      .then((r) => r.json())
      .then((data) => {
        if (cancelled) return;
        const list = (data.screenings ?? []) as ApiScreening[];
        setScreenings(list);
        if (list.length > 0) {
          setSelectedDate(list[0].screeningDate);
          setSelectedScreeningId(list[0].id);
          setSelectedLanguage(list[0].language);
        }
      })
      .catch(() => {
        if (!cancelled) setError("Unable to load screenings. Please try again.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [movie]);

  const uniqueDates = useMemo(() => {
    return Array.from(new Set(screenings.map((s) => s.screeningDate)));
  }, [screenings]);

  const screeningsForDate = useMemo(() => {
    return screenings.filter((s) => s.screeningDate === selectedDate);
  }, [screenings, selectedDate]);

  const activeScreening = useMemo(() => {
    return (
      screeningsForDate.find((s) => s.id === selectedScreeningId) ??
      screeningsForDate[0] ??
      null
    );
  }, [screeningsForDate, selectedScreeningId]);

  if (!movie) return null;

  const languages = movie.id === "doomsday"
    ? ["English (IMAX)", "Hindi"]
    : movie.id === "ramayana"
      ? ["Hindi", "Tamil", "Telugu"]
      : ["Hindi", "English"];

  const handleProceed = () => {
    if (!activeScreening) return;
    const params = new URLSearchParams({
      movie: movie.id,
      screeningId: activeScreening.id,
      guests: String(guests),
      lang: selectedLanguage || activeScreening.language,
    });
    router.push(`/book?${params.toString()}`);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Select screening for ${movie.title}`}
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0D090B]/88 p-4 backdrop-blur-md"
    >
      <div className="w-full max-w-xl rounded-xl border border-[#350B1B] bg-[#0D090B] p-6 text-[#F7F3EE] sm:p-8">
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-[10px] font-semibold tracking-[0.2em] text-[#C9B9BE] uppercase">
              Demo Screening Selection
            </p>
            <h2
              className="mt-1 text-3xl font-semibold text-[#F7F3EE]"
              style={{ fontFamily: "var(--font-display)" }}
            >
              {movie.title}
            </h2>
            <p className="mt-1 text-xs text-[#C9B9BE]">
              {movie.genre} · {movie.subtitle}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close screening selection"
            className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border border-[#F7F3EE]/18 text-[#F7F3EE] transition-colors hover:border-[#72132F] hover:bg-[#72132F]"
          >
            <X size={16} />
          </button>
        </div>

        {loading ? (
          <div className="py-12 text-center text-xs tracking-[0.16em] text-[#C9B9BE] uppercase">
            Loading auditorium screenings...
          </div>
        ) : error ? (
          <div className="py-8 text-center text-xs text-[#C87890]">{error}</div>
        ) : (
          <div className="mt-6 space-y-5">
            {/* Screening Date */}
            <div>
              <p className="mb-2 flex items-center gap-2 text-[10px] font-semibold tracking-[0.16em] text-[#C9B9BE] uppercase">
                <Calendar size={12} className="text-[#72132F]" /> Screening Date
              </p>
              <div className="grid grid-cols-4 gap-2">
                {uniqueDates.map((d) => {
                  const lbl = formatDateLabel(d);
                  const active = selectedDate === d;
                  return (
                    <button
                      key={d}
                      type="button"
                      onClick={() => {
                        setSelectedDate(d);
                        const first = screenings.find((s) => s.screeningDate === d);
                        if (first) setSelectedScreeningId(first.id);
                      }}
                      className={`cursor-pointer rounded-lg border px-3 py-2 text-center transition-colors ${
                        active
                          ? "border-[#72132F] bg-[#72132F] text-[#F7F3EE]"
                          : "border-[#F7F3EE]/12 bg-[#160D12] text-[#C9B9BE] hover:text-[#F7F3EE]"
                      }`}
                    >
                      <span className="block text-[10px] uppercase">{lbl.day}</span>
                      <span className="block font-mono text-xs font-semibold">
                        {lbl.date}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Showtime & Live Seat Count */}
            <div>
              <p className="mb-2 flex items-center gap-2 text-[10px] font-semibold tracking-[0.16em] text-[#C9B9BE] uppercase">
                <Clock size={12} className="text-[#72132F]" /> Showtime & Availability
              </p>
              <div className="grid grid-cols-3 gap-2.5">
                {screeningsForDate.map((s) => {
                  const active = activeScreening?.id === s.id;
                  return (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => setSelectedScreeningId(s.id)}
                      className={`cursor-pointer rounded-lg border px-3 py-2.5 text-left transition-colors ${
                        active
                          ? "border-[#72132F] bg-[#350B1B] text-[#F7F3EE]"
                          : "border-[#F7F3EE]/12 bg-[#160D12] text-[#C9B9BE] hover:text-[#F7F3EE]"
                      }`}
                    >
                      <span className="block font-mono text-sm font-semibold text-[#F7F3EE]">
                        {s.showtime}
                      </span>
                      <span className="mt-0.5 block text-[10px] text-[#C9B9BE]">
                        {s.availableSeats}/{s.totalSeats} seats
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Language, Auditorium & Guests */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <label className="mb-1.5 flex items-center gap-1.5 text-[10px] font-semibold tracking-[0.14em] text-[#C9B9BE] uppercase">
                  <Globe size={12} className="text-[#72132F]" /> Language
                </label>
                <select
                  aria-label="Language"
                  value={selectedLanguage || activeScreening?.language || languages[0]}
                  onChange={(e) => setSelectedLanguage(e.target.value)}
                  className="w-full cursor-pointer rounded-lg border border-[#F7F3EE]/14 bg-[#160D12] px-3 py-2 text-xs text-[#F7F3EE] focus:border-[#72132F] focus:outline-none"
                >
                  {languages.map((l) => (
                    <option key={l} value={l}>
                      {l}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <p className="mb-1.5 flex items-center gap-1.5 text-[10px] font-semibold tracking-[0.14em] text-[#C9B9BE] uppercase">
                  <Film size={12} className="text-[#72132F]" /> Auditorium
                </p>
                <div className="rounded-lg border border-[#F7F3EE]/14 bg-[#160D12] px-3 py-2 text-xs text-[#F7F3EE]">
                  {activeScreening?.auditoriumName ?? "CineVerse Grand · PVR IMAX"}
                </div>
              </div>

              <div>
                <label className="mb-1.5 flex items-center gap-1.5 text-[10px] font-semibold tracking-[0.14em] text-[#C9B9BE] uppercase">
                  <Users size={12} className="text-[#72132F]" /> Guests
                </label>
                <select
                  aria-label="Number of guests"
                  value={guests}
                  onChange={(e) => setGuests(Number(e.target.value))}
                  className="w-full cursor-pointer rounded-lg border border-[#F7F3EE]/14 bg-[#160D12] px-3 py-2 text-xs text-[#F7F3EE] focus:border-[#72132F] focus:outline-none"
                >
                  {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
                    <option key={n} value={n}>
                      {n} {n === 1 ? "Guest" : "Guests"}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex items-center justify-between gap-4 border-t border-[#350B1B] pt-4">
              <p className="text-[11px] text-[#C9B9BE]">
                Demo screening · 5-minute seat hold upon selection
              </p>
              <button
                type="button"
                disabled={!activeScreening}
                onClick={handleProceed}
                className="cursor-pointer rounded-lg bg-[#72132F] px-6 py-3 text-xs font-semibold tracking-[0.14em] text-[#F7F3EE] uppercase transition-colors hover:bg-[#8E1F42] disabled:cursor-not-allowed disabled:bg-[#241419]"
              >
                Enter 3D Auditorium
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
