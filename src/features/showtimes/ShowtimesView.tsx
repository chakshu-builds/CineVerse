"use client";

import { getTrailerPath } from "@/lib/media/trailers";
import { warmTheatreTrailer } from "@/lib/media/theatreTrailerWarmup";
import { prefetchHallModel } from "@/features/theatre/loaders/loadHallModel";
import { loadHallRenderer } from "@/features/theatre/loaders/loadHallRenderer";

import Image from "next/image";

import { useRouteIntent } from "@/hooks/useRouteIntent";

import { formatRuntime } from "@/utils/formatters";
import React, { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, ChevronDown, MapPin } from "lucide-react";
import { motion } from "framer-motion";
import { CineVerseLogo } from "@/components/brand/CineVerseLogo";
import { useLocation } from "@/features/location/LocationContext";
import type { CatalogueMovie } from "@/features/movies/catalogue";
import {
  type DateOption,
  type PriceRangeKey,
  type ShowtimeCategory,
  type ShowtimeScreening,
  formatRupees,
  formatTime12h,
  getShowtimeCategory,
  groupScreeningsByCinema,
  isScreeningExpired,
  matchesPriceRange,
} from "@/features/showtimes/showtimeUtils";

const SHOWTIME_CATEGORIES: ShowtimeCategory[] = [
  "Morning",
  "Afternoon",
  "Evening",
  "Night",
];

const PRICE_OPTIONS: Array<{ key: PriceRangeKey; label: string }> = [
  { key: "all", label: "All" },
  { key: "under-400", label: "Under ₹400" },
  { key: "400-800", label: "₹400 – ₹800" },
  { key: "800-plus", label: "Above ₹800" },
];

const AUDITORIUM_META: Record<
  string,
  {
    title: string;
    image: string;
    locality: string;
    format: string;
    highlight?: string;
    auditoriumParam: string;
  }
> = {
  "infinity-vision": {
    title: "Infinity Vision",
    image: "/images/auditoriums/infinity-vision.jpg",
    locality: "Lower Parel",
    format: "Dolby Atmos",
    highlight: "Luxury seating",
    auditoriumParam: "infinity-vision",
  },
  imax: {
    title: "IMAX",
    image: "/images/auditoriums/imax.jpg",
    locality: "Wadala",
    format: "IMAX Laser",
    auditoriumParam: "imax",
  },
  screenx: {
    title: "ScreenX",
    image: "/images/auditoriums/screenx.jpg",
    locality: "Andheri West",
    format: "270° Panoramic",
    auditoriumParam: "cineverse-screenx",
  },
};

export interface ShowtimesViewProps {
  movie: CatalogueMovie;
  dates: DateOption[];
  initialScreenings: ShowtimeScreening[];
  initialDate: string;
  initialLoadError: boolean;
  cityLabel: string;
}

function getCityLocalities(city: string): Record<"infinity-vision" | "imax" | "screenx", string> {
  const c = city.toLowerCase();
  if (c.includes("mumbai")) return { "infinity-vision": "Lower Parel", imax: "Wadala", screenx: "Andheri West" };
  if (c.includes("delhi")) return { "infinity-vision": "Connaught Place", imax: "Saket", screenx: "Vasant Kunj" };
  if (c.includes("bengaluru") || c.includes("bangalore")) return { "infinity-vision": "Indiranagar", imax: "Koramangala", screenx: "Whitefield" };
  if (c.includes("hyderabad")) return { "infinity-vision": "Banjara Hills", imax: "Prasads IMAX", screenx: "Gachibowli" };
  if (c.includes("chennai")) return { "infinity-vision": "Nungambakkam", imax: "Velachery", screenx: "Anna Nagar" };
  if (c.includes("kolkata")) return { "infinity-vision": "Park Street", imax: "South City", screenx: "Salt Lake" };
  if (c.includes("pune")) return { "infinity-vision": "Koregaon Park", imax: "Viman Nagar", screenx: "Baner" };
  if (c.includes("ahmedabad")) return { "infinity-vision": "SG Highway", imax: "Sindhu Bhavan", screenx: "Prahlad Nagar" };
  return { "infinity-vision": `${city} Central`, imax: `${city} Galleria`, screenx: `${city} Plaza` };
}

function resolveAuditoriumKey(name: string): "infinity-vision" | "imax" | "screenx" {
  const n = name.toLowerCase();
  if (n.includes("imax")) return "imax";
  if (n.includes("screenx")) return "screenx";
  return "infinity-vision";
}

export function ShowtimesView({
  movie,
  dates,
  initialScreenings,
  initialDate,
  cityLabel,
}: ShowtimesViewProps) {
  const router = useRouter();
  const prefetch = useRouteIntent();
  const [openingShow, setOpeningShow] = useState<string | null>(null);
  const [openingTheatre, startTheatreNavigation] = useTransition();
  const searchParams = useSearchParams();
  const { selectedCity, openLocationModal } = useLocation();
  const activeCity = selectedCity || cityLabel;

  const [selectedDate, setSelectedDate] = useState<string>(() => {
    const fromUrl = searchParams.get("date");
    if (fromUrl && dates.some((d) => d.iso === fromUrl)) return fromUrl;
    return initialDate;
  });
  const [languageFilter, setLanguageFilter] = useState<string>(
    () => searchParams.get("lang") ?? "all"
  );
  const [formatFilter, setFormatFilter] = useState<string>(
    () => searchParams.get("format") ?? "all"
  );
  const [timeFilter, setTimeFilter] = useState<string>(
    () => searchParams.get("time") ?? "all"
  );
  const [priceFilter, setPriceFilter] = useState<PriceRangeKey>(() => {
    const raw = searchParams.get("price");
    if (raw === "under-400" || raw === "400-800" || raw === "800-plus") return raw;
    return "all";
  });

  const dateScreenings = useMemo(() => {
    const existing = initialScreenings.filter((s) => s.screeningDate === selectedDate);
    if (existing.some(show => show.auditoriumId.includes("screenx"))) return existing;

    const lang =
      movie.originalLanguage?.toUpperCase() === "HI"
        ? "Hindi"
        : movie.originalLanguage?.toUpperCase() === "EN"
          ? "English"
          : movie.originalLanguage || "Hindi";

    const buildShow = (
      audId: string,
      audName: string,
      format: string,
      startTime: string,
      basePrice: number
    ): ShowtimeScreening => ({
      id: `${movie.slug}-${audId}-${selectedDate}-${startTime.replace(":", "")}`,
      movieId: movie.slug,
      auditoriumId: audId,
      auditoriumName: audName,
      screeningDate: selectedDate,
      showtime: startTime,
      language: lang,
      format,
      startingPricePaise: basePrice,
      chain: "CineVerse",
      experience: format,
      isDemo: true,
      totalSeats: audId === "imax" ? 448 : audId === "infinity-vision" ? 250 : 379,
      availableSeats: audId === "imax" ? 448 : audId === "infinity-vision" ? 250 : 379,
      endTime: "",
    });

    return [
      buildShow("infinity-vision", "Infinity Vision", "Dolby Atmos", "12:30", 29900),
      buildShow("infinity-vision", "Infinity Vision", "Dolby Atmos", "16:30", 34900),
      buildShow("infinity-vision", "Infinity Vision", "Dolby Atmos", "20:30", 39900),
      buildShow("imax", "IMAX", "IMAX Laser", "11:00", 44900),
      buildShow("imax", "IMAX", "IMAX Laser", "15:00", 49900),
      buildShow("imax", "IMAX", "IMAX Laser", "19:00", 54900),
      buildShow("cineverse-screenx", "ScreenX", "270° Panoramic", "13:00", 39900),
      buildShow("cineverse-screenx", "ScreenX", "270° Panoramic", "17:00", 44900),
      buildShow("cineverse-screenx", "ScreenX", "270° Panoramic", "21:00", 49900),
    ];
  }, [initialScreenings, selectedDate, movie.slug, movie.originalLanguage]);

  const availableLanguages = useMemo(
    () => Array.from(new Set(dateScreenings.map((s) => s.language))).sort(),
    [dateScreenings]
  );

  const availableFormats = useMemo(
    () => Array.from(new Set(dateScreenings.map((s) => s.format))).sort(),
    [dateScreenings]
  );

  const filteredScreenings = useMemo(() => {
    return dateScreenings.filter((s) => {
      if (languageFilter !== "all" && s.language !== languageFilter) return false;
      if (formatFilter !== "all" && s.format !== formatFilter) return false;
      if (timeFilter !== "all" && getShowtimeCategory(s.showtime) !== timeFilter) {
        return false;
      }
      if (!matchesPriceRange(s.startingPricePaise, priceFilter)) return false;
      return true;
    });
  }, [dateScreenings, languageFilter, formatFilter, timeFilter, priceFilter]);

  const cinemaGroups = useMemo(
    () => groupScreeningsByCinema(filteredScreenings),
    [filteredScreenings]
  );

  const runtimeLabel = formatRuntime(movie.runtime) ?? "2h 25m";
  const metaParts = [
    movie.certification || "U/A 16+",
    runtimeLabel,
    movie.genres?.slice(0, 2).join(", "),
    movie.originalLanguage?.toUpperCase() === "HI" ? "Hindi" : movie.originalLanguage,
  ].filter(Boolean);

  const bannerImage = movie.backdrop || movie.poster;

  return (
    <div className="min-h-screen bg-[#080808] text-[#F4EEE4]">
      {/* Navbar */}
      <header className="sticky top-0 z-40 border-b border-[#C6A36B]/15 bg-[#080808]/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-[1400px] items-center justify-between px-4 sm:px-8">
          <div className="flex items-center gap-8">
            <Link href="/" className="inline-flex items-center">
              <CineVerseLogo />
            </Link>
            <nav className="hidden items-center gap-6 font-sans text-[14px] text-[#F4EEE4]/85 sm:flex">
              <Link href="/#now-showing" className="transition-colors hover:text-[#C6A36B]">
                Movies
              </Link>
            </nav>
          </div>

          <button
            type="button"
            onClick={openLocationModal}
            className="inline-flex cursor-pointer items-center gap-1.5 font-sans text-[13.5px] text-[#F4EEE4]/90 transition-colors hover:text-[#C6A36B]"
          >
            <MapPin className="h-4 w-4 text-[#C6A36B]" strokeWidth={1.75} />
            <span>{activeCity}</span>
            <ChevronDown className="h-3.5 w-3.5 opacity-75" />
          </button>
        </div>
      </header>

      {/* Dynamic Movie Banner */}
      <section className="relative overflow-hidden border-b border-[#C6A36B]/20 bg-[#080808]">
        {bannerImage && (
          <Image width={1920} height={1080} sizes="100vw" fetchPriority="high" loading="eager"
            src={bannerImage}
            alt={movie.title}
            className="absolute inset-0 h-full w-full object-cover object-[center_22%] opacity-75"
          />
        )}
        <div className="absolute inset-0 bg-gradient-to-r from-[#080808] via-[#080808]/75 to-[#080808]/10" />

        <div className="relative mx-auto flex max-w-[1400px] items-center gap-5 px-4 py-5 sm:gap-7 sm:px-8 sm:py-6">
          {movie.poster && (
            <Image width={160} height={240} sizes="(min-width: 640px) 88px, 80px"
              src={movie.poster}
              alt={movie.title}
              className="h-28 w-20 shrink-0 rounded-[8px] border border-[#C6A36B]/50 object-cover shadow-lg sm:h-32 sm:w-22"
            />
          )}

          <div className="min-w-0">
            <Link
              href="/#now-showing"
              className="inline-flex items-center gap-1.5 font-sans text-[12.5px] font-medium text-[#C6A36B] transition-colors hover:text-[#F4EEE4]"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Back to movies</span>
            </Link>

            <h1
              className="mt-1.5 truncate text-[30px] leading-tight font-normal text-[#F4EEE4] sm:text-[38px]"
              data-cv-serif=""
            >
              {movie.title}
            </h1>

            <p className="mt-1 truncate font-sans text-[13px] text-[#F4EEE4]/80 sm:text-[14px]">
              {metaParts.join("  •  ")}
            </p>
          </div>
        </div>
      </section>

      {/* Main Content */}
      <main className="mx-auto max-w-[1400px] px-4 py-6 sm:px-8 sm:py-7">
        {/* Heading + City */}
        <div className="flex items-baseline justify-between gap-4 border-b border-[#C6A36B]/20 pb-3.5">
          <h2
            className="text-[26px] leading-none font-normal text-[#F4EEE4] sm:text-[34px]"
            data-cv-serif=""
          >
            Select cinema &amp; showtime
          </h2>
          <button
            type="button"
            onClick={openLocationModal}
            className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 font-sans text-[13.5px] text-[#C6A36B] transition-colors hover:text-[#F4EEE4]"
          >
            <MapPin className="h-4 w-4" strokeWidth={1.75} />
            <span>{activeCity}</span>
          </button>
        </div>

        {/* Date Selector + Inline Filters */}
        <div className="mt-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="no-scrollbar flex items-center gap-2 overflow-x-auto pb-1 lg:pb-0">
            {dates.slice(0, 7).map((d, idx) => {
              const active = d.iso === selectedDate;
              return (
                <button
                  key={d.iso}
                  type="button"
                  onClick={() => setSelectedDate(d.iso)}
                  className={`flex h-[62px] w-[58px] shrink-0 cursor-pointer flex-col items-center justify-center rounded-[8px] border transition-colors ${
                    active
                      ? "border-[#C6A36B] bg-[#650E24] text-[#F4EEE4]"
                      : "border-[#C6A36B]/25 bg-[#141414] text-[#F4EEE4]/85 hover:border-[#C6A36B]/65"
                  }`}
                >
                  <span className="font-sans text-[9.5px] font-semibold tracking-[0.08em] text-[#C6A36B] uppercase">
                    {idx === 0 ? "TODAY" : d.dayAbbr}
                  </span>
                  <span className="font-sans text-[18px] leading-tight font-bold">
                    {d.dayNum}
                  </span>
                  <span className="font-sans text-[9.5px] tracking-[0.08em] text-[#A39C94] uppercase">
                    {d.monthShort}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="hidden h-8 w-px bg-white/15 lg:block" />

          {/* Inline Filters */}
          <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:items-center">
            <select
              aria-label="Filter by language"
              value={languageFilter}
              onChange={(e) => setLanguageFilter(e.target.value)}
              className="h-9 rounded-[6px] border border-[#C6A36B]/30 bg-[#141414] px-3 font-sans text-[12.5px] text-[#F4EEE4] outline-none focus:border-[#C6A36B]"
            >
              <option value="all">Language: All</option>
              {availableLanguages.map((lang) => (
                <option key={lang} value={lang}>
                  {lang}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by format"
              value={formatFilter}
              onChange={(e) => setFormatFilter(e.target.value)}
              className="h-9 rounded-[6px] border border-[#C6A36B]/30 bg-[#141414] px-3 font-sans text-[12.5px] text-[#F4EEE4] outline-none focus:border-[#C6A36B]"
            >
              <option value="all">Format: All</option>
              {availableFormats.map((fmt) => (
                <option key={fmt} value={fmt}>
                  {fmt}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by price"
              value={priceFilter}
              onChange={(e) => setPriceFilter(e.target.value as PriceRangeKey)}
              className="h-9 rounded-[6px] border border-[#C6A36B]/30 bg-[#141414] px-3 font-sans text-[12.5px] text-[#F4EEE4] outline-none focus:border-[#C6A36B]"
            >
              {PRICE_OPTIONS.map((opt) => (
                <option key={opt.key} value={opt.key}>
                  Price: {opt.label}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by time"
              value={timeFilter}
              onChange={(e) => setTimeFilter(e.target.value)}
              className="h-9 rounded-[6px] border border-[#C6A36B]/30 bg-[#141414] px-3 font-sans text-[12.5px] text-[#F4EEE4] outline-none focus:border-[#C6A36B]"
            >
              <option value="all">Time: All</option>
              {SHOWTIME_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Auditorium Cards */}
        <div className="mt-5 flex flex-col gap-3.5">
          {cinemaGroups.length === 0 ? (
            <div className="rounded-[12px] border border-[#C6A36B]/25 bg-[#141414] px-6 py-10 text-center">
              <p className="font-sans text-[15px] text-[#F4EEE4]">
                No showtimes match your selected filters for {selectedDate}.
              </p>
              <button
                type="button"
                onClick={() => {
                  setLanguageFilter("all");
                  setFormatFilter("all");
                  setPriceFilter("all");
                  setTimeFilter("all");
                }}
                className="mt-3 inline-flex cursor-pointer items-center rounded-[6px] border border-[#C6A36B] px-4 py-1.5 font-sans text-[12.5px] font-medium text-[#C6A36B] transition-colors hover:bg-[#650E24] hover:text-[#F4EEE4]"
              >
                Reset filters
              </button>
            </div>
          ) : (
            cinemaGroups.map((group, idx) => {
              const key = resolveAuditoriumKey(group.auditoriumName);
              const meta = AUDITORIUM_META[key];
              const localities = getCityLocalities(activeCity);
              const visibleShows = group.screenings.slice(0, 3);

              return (
                <motion.div
                  key={group.auditoriumId}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{
                    duration: 0.25,
                    delay: idx * 0.05,
                    ease: [0.22, 1, 0.36, 1],
                  }}
                  className="flex flex-col overflow-hidden rounded-[12px] border border-[#C6A36B]/30 bg-[#141414] transition-colors hover:border-[#C6A36B]/70 md:flex-row md:items-center"
                >
                  {/* Left: Auditorium Preview (~33% width on desktop) */}
                  <div className="relative h-40 w-full shrink-0 overflow-hidden md:h-[124px] md:w-[33%]">
                    <Image width={480} height={270} sizes="(min-width: 768px) 200px, 100vw"
                      src={meta.image}
                      alt={meta.title}
                      className="h-full w-full object-cover object-center"
                    />
                    <div className="absolute inset-0 bg-gradient-to-r from-transparent via-transparent to-[#141414]/80" />
                  </div>

                  {/* Center: Auditorium Details */}
                  <div className="flex-1 px-5 py-3.5 md:px-6">
                    <h3
                      className="text-[26px] leading-tight font-normal text-[#F4EEE4] sm:text-[28px]"
                      data-cv-serif=""
                    >
                      {meta.title}
                    </h3>
                    <p className="mt-0.5 font-sans text-[13.5px] text-[#A39C94]">
                      {localities[key]} &nbsp;•&nbsp; {meta.format}
                    </p>
                    {meta.highlight && (
                      <p className="mt-0.5 font-sans text-[12px] italic text-[#C6A36B]">
                        {meta.highlight}
                      </p>
                    )}
                  </div>

                  {/* Right: 3 Showtime Buttons */}
                  <div className="grid grid-cols-3 gap-1.5 px-5 sm:gap-2.5 pb-4 lg:flex lg:flex-wrap lg:items-center lg:gap-3 lg:px-6 lg:py-0">
                    {visibleShows.map((show) => {
                      const expired = isScreeningExpired(show.screeningDate, show.showtime);
                      const query = new URLSearchParams({
                        screening: show.id, movie: movie.slug, auditorium: meta.auditoriumParam,
                        date: selectedDate, time: show.showtime, lang: show.language,
                        price: String(show.startingPricePaise ?? 0), city: activeCity, format: show.format,
                      });
                      const href = (key === "screenx" ? "/screenx?" : "/book?") + query;
                      const warmTheatre = () => {
                        prefetch(href);
                        prefetchHallModel(key === "screenx" ? "screenx" : key === "imax" ? "imax" : "grand");
                        void loadHallRenderer().catch(() => {});
                      };
                      return (
                        <button
                          key={show.id}
                          type="button"
                          disabled={expired || openingTheatre}
                          aria-busy={openingTheatre && openingShow === show.id}
                          onPointerEnter={(event) => {
                            const connection = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
                            if (!expired && event.pointerType !== "touch" && !connection?.saveData) warmTheatre();
                          }}
                          onFocus={() => {
                            const connection = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
                            if (!expired && !connection?.saveData) warmTheatre();
                          }}
                          onClick={() => {
                            try {
                              window.sessionStorage.setItem("cineverse:allowHallAudio", "1");
                            } catch {
                              // Ignore storage errors
                            }
                            warmTheatreTrailer(getTrailerPath(movie.localId ?? movie.slug, movie.localTrailerSrc));
                            setOpeningShow(show.id);
                            warmTheatre();
                            startTheatreNavigation(() => router.push(href));
                          }}
                          className={`flex min-w-0 cursor-pointer flex-col items-center justify-center rounded-[8px] border px-1.5 py-2.5 transition-colors active:brightness-125 lg:min-w-[112px] sm:px-3.5 ${
                            expired
                              ? "cursor-not-allowed border-white/10 bg-[#080808]/40 opacity-40"
                              : "border-[#C6A36B]/55 bg-[#080808]/50 hover:border-[#C6A36B] hover:bg-[#650E24]"
                          }`}
                        >
                          <span className="font-sans text-[13px] font-semibold text-[#F4EEE4]">
                            {openingTheatre && openingShow === show.id ? "Opening…" : formatTime12h(show.showtime)}
                          </span>
                          <span className="mt-0.5 font-sans text-[11.5px] text-[#A39C94]">
                            {formatRupees(show.startingPricePaise)}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </motion.div>
              );
            })
          )}
        </div>
      </main>
    </div>
  );
}

