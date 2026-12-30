"use client";

import dynamic from "next/dynamic";
import { getTrailerPath } from "@/lib/media/trailers";

import { formatRuntime } from "@/utils/formatters";
import { useScrollBounds, useScrolledPast } from "@/hooks/useScroll";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import gsap from "gsap";
import {
  ArrowRight,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  MapPin,
  Search,
  Star,
} from "lucide-react";
import { CineVerseLogo } from "@/components/brand/CineVerseLogo";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import { ExploreFilmsOverlay } from "@/features/movies/ExploreFilmsOverlay";
import { FEATURED_MOVIES } from "@/features/movies/featuredMovies";
import { useLocation } from "@/features/location/LocationContext";
import type { CatalogueMovie } from "@/features/movies/catalogue";

const WatchTrailerButton = dynamic(
  () => import("@/features/movies/TrailerPlayer").then(module => module.WatchTrailerButton)
);


export interface MovieDetailsViewProps {
  movie: CatalogueMovie;
  availableFormats: string[];
  hasActiveScreenings: boolean;
}

function formatReleaseDate(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const date = new Date(`${iso}T00:00:00`);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function getInitials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");
}

export function MovieDetailsView({
  movie,
  availableFormats,
  hasActiveScreenings,
}: MovieDetailsViewProps) {
  const router = useRouter();
  const reducedMotion = useReducedMotion();
  const navScrolled = useScrolledPast(36);
  const [exploreOpen, setExploreOpen] = useState(false);
  const { selectedCity, openLocationModal } = useLocation();
  const [synopsisExpanded, setSynopsisExpanded] = useState(false);

  const heroCopyRef = useRef<HTMLDivElement | null>(null);
  const posterRef = useRef<HTMLDivElement | null>(null);
  const castCarouselRef = useRef<HTMLDivElement | null>(null);

  const todayIso = new Date().toISOString().slice(0, 10);
  const isUpcoming = Boolean(movie.releaseDate && movie.releaseDate > todayIso);
  const isBookable = Boolean(movie.localId && (hasActiveScreenings || movie.bookable));
  const bookingMovieId = movie.localId ?? movie.slug;
  const trailerPath = getTrailerPath(movie.localId ?? movie.slug, movie.localTrailerSrc);
  const bookingHref = `/movies/${encodeURIComponent(movie.slug)}/showtimes`;

  const statusLabel = isBookable
    ? "NOW SHOWING"
    : isUpcoming
      ? "COMING SOON"
      : "FEATURED";

  const backdropSrc = movie.backdrop ?? movie.poster ?? null;
  const posterSrc = movie.poster ?? movie.backdrop ?? null;

  const metadataParts = [
    movie.certification,
    formatRuntime(movie.runtime),
    movie.genres.slice(0, 2).join(", "),
    movie.languages[0],
  ].filter((item): item is string => Boolean(item));

  const overview = movie.overview?.trim() ?? "";
  const isLongOverview = overview.length > 180;
  const displayOverview =
    synopsisExpanded || !isLongOverview
      ? overview
      : `${overview.slice(0, 175).replace(/\s+\S*$/, "")}…`;

  const castEntries = [
    ...movie.cast.map((member) => ({
      key: `cast-${member.tmdbPersonId}`,
      name: member.name,
      role: member.character ? `as ${member.character}` : "Cast",
      profileImage: member.profileImage,
    })),
    ...(movie.director
      ? [
          {
            key: `director-${movie.director}`,
            name: movie.director,
            role: "Director",
            profileImage: null,
          },
        ]
      : []),
  ];

  useEffect(() => {
    if (reducedMotion) return;
    if (posterRef.current) {
      gsap.fromTo(
        posterRef.current,
        { opacity: 0, y: 14 },
        {
          opacity: 1,
          y: 0,
          duration: 0.45,
          ease: "power2.out",
          clearProps: "transform,opacity",
        }
      );
    }
    if (heroCopyRef.current) {
      gsap.fromTo(
        Array.from(heroCopyRef.current.children),
        { opacity: 0, y: 12 },
        {
          opacity: 1,
          y: 0,
          duration: 0.42,
          stagger: 0.06,
          ease: "power2.out",
          clearProps: "transform,opacity",
        }
      );
    }
  }, [movie.slug, reducedMotion]);

  const { canPrev: canScrollPrev, canNext: canScrollNext, update: updateCastOverflow } = useScrollBounds(castCarouselRef, castEntries.length);

  const scrollCastBy = (direction: -1 | 1) => {
    const el = castCarouselRef.current;
    if (!el) return;
    el.scrollBy({
      left: direction * Math.max(260, el.clientWidth * 0.72),
      behavior: reducedMotion ? "auto" : "smooth",
    });
  };

  return (
    <div className="min-h-screen w-full overflow-x-clip bg-[#080808] text-[#F4EEE4]">
      {/* Existing Transparent CineVerse Navbar */}
      <header
        className={`fixed inset-x-0 top-0 z-40 transition-colors duration-300 ${
          navScrolled
            ? "bg-[#080808]/92 lg:backdrop-blur-md"
            : "bg-transparent"
        }`}
        style={{ paddingTop: "env(safe-area-inset-top)" }}
      >
        <div className="flex h-[64px] w-full items-center justify-between px-4 sm:h-[72px] sm:px-5 lg:h-[80px] lg:px-[4%]">
          <div className="flex min-w-0 items-center gap-4 lg:gap-7">
            <Link
              href="/"
              className="cv-focus-ring flex shrink-0 items-center text-[#F4EEE4]"
              aria-label="CineVerse Home"
            >
              <span className="hidden sm:inline-flex">
                <CineVerseLogo />
              </span>
              <span className="inline-flex sm:hidden">
                <CineVerseLogo compact />
              </span>
            </Link>

            <span
              aria-hidden="true"
              className="hidden h-6 w-px bg-[#F4EEE4]/30 md:block"
            />

            <nav
              aria-label="Primary Navigation"
              className="hidden items-center gap-7 font-sans text-[17px] font-medium text-[#F4EEE4]/95 md:flex lg:gap-8 lg:text-[18px]"
            >
              <Link
                href="/#catalogue-movies"
                className="cv-focus-ring whitespace-nowrap transition-colors duration-200 hover:text-white"
              >
                Movies
              </Link>
            </nav>
          </div>

          <div className="flex shrink-0 items-center gap-1 font-sans text-[15px] font-medium text-[#F4EEE4]/95 sm:gap-4 lg:gap-6 lg:text-[17px]">
            <button
              type="button"
              onClick={() => setExploreOpen(true)}
              aria-label="Search films"
              className="cv-focus-ring inline-flex h-[44px] w-[44px] cursor-pointer items-center justify-center text-[#F4EEE4]/95 transition-colors duration-200 hover:text-white"
            >
              <Search className="h-[20px] w-[20px] lg:h-[22px] lg:w-[22px]" strokeWidth={1.75} />
            </button>

            <div className="relative">
              <button
                type="button"
                onClick={openLocationModal}
                aria-label="Selected city"
                className="cv-focus-ring inline-flex h-[44px] min-w-[44px] cursor-pointer items-center justify-center gap-1 px-1.5 text-[#F4EEE4]/95 transition-colors duration-200 hover:text-white"
              >
                <MapPin className="h-[19px] w-[19px] lg:h-[20px] lg:w-[20px]" strokeWidth={1.75} />
                <span className="hidden whitespace-nowrap sm:inline">{selectedCity}</span>
                <ChevronDown className="hidden h-4 w-4 opacity-80 sm:inline" strokeWidth={1.75} />
              </button>

            </div>
          </div>
        </div>
      </header>

      {/* Main Content with bottom padding for sticky mobile booking CTA */}
      <main className="pb-[calc(92px+env(safe-area-inset-bottom))] md:pb-16">
        {/* Hero Backdrop Section */}
        <section className="relative w-full overflow-hidden bg-[#080808]">
          {/* Desktop Full-Width Backdrop */}
          <div className="relative hidden min-h-[600px] w-full md:flex md:items-center lg:min-h-[660px] xl:min-h-[720px]">
            {backdropSrc && (
              <Image
                src={backdropSrc}
                alt={movie.title}
                fill
                priority
                unoptimized
                sizes="100vw"
                className="object-cover object-top transition-opacity duration-500"
              />
            )}

            {/* Left-to-right dark gradient preserving artwork on right */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0"
              style={{
                background:
                  "linear-gradient(90deg, rgba(8,8,8,0.94) 0%, rgba(8,8,8,0.82) 32%, rgba(8,8,8,0.48) 54%, rgba(8,8,8,0.14) 76%, rgba(8,8,8,0.06) 100%)",
              }}
            />
            {/* Top readability fade for transparent navbar */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 top-0 h-32"
              style={{
                background:
                  "linear-gradient(180deg, rgba(8,8,8,0.68) 0%, rgba(8,8,8,0.22) 55%, transparent 100%)",
              }}
            />
            {/* Seamless bottom fade into #080808 */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 bottom-0 h-44"
              style={{
                background:
                  "linear-gradient(0deg, #080808 0%, rgba(8,8,8,0.78) 38%, rgba(8,8,8,0.22) 72%, transparent 100%)",
              }}
            />

            {/* Desktop Foreground Composition */}
            <div className="relative z-10 flex w-full items-center gap-8 px-[4%] pt-28 pb-16 lg:gap-12">
              {posterSrc && (
                <div
                  ref={posterRef}
                  className="relative aspect-[2/3] w-[clamp(220px,18vw,320px)] shrink-0 overflow-hidden rounded-[6px] border border-[#C6A36B]/85 bg-[#141414]"
                >
                  <Image
                    src={posterSrc}
                    alt={`${movie.title} poster`}
                    fill
                    priority
                    unoptimized
                    sizes="(max-width: 1024px) 220px, 320px"
                    className="object-cover"
                  />
                </div>
              )}

              <div ref={heroCopyRef} className="min-w-0 max-w-[540px]">
                <p className="font-sans text-[12px] font-semibold tracking-[0.26em] text-[#C6A36B] uppercase lg:text-[13px]">
                  {statusLabel}
                </p>

                {movie.logo ? (
                  <div className="relative mt-3 h-[clamp(76px,9vw,150px)] w-full max-w-[420px]">
                    <Image
                      src={movie.logo}
                      alt={movie.title}
                      fill
                      priority
                      unoptimized
                      sizes="420px"
                      className="object-contain object-left"
                    />
                  </div>
                ) : (
                  <h1
                    className="mt-3 text-[clamp(40px,4.5vw,66px)] leading-[1.03] font-semibold tracking-[-0.02em] text-[#F4EEE4]"
                    data-cv-serif=""
                  >
                    {movie.title}
                  </h1>
                )}

                <div className="mt-4 flex flex-wrap items-center gap-x-2.5 gap-y-1 font-sans text-[14px] font-medium text-[#F4EEE4]/92 lg:text-[15px]">
                  {metadataParts.map((part, idx) => (
                    <React.Fragment key={part}>
                      {idx > 0 && (
                        <span aria-hidden="true" className="text-[#F4EEE4]/45">
                          •
                        </span>
                      )}
                      <span>{part}</span>
                    </React.Fragment>
                  ))}
                  {movie.rating !== null && movie.rating > 0 && (
                    <>
                      <span aria-hidden="true" className="text-[#F4EEE4]/45">
                        •
                      </span>
                      <span className="inline-flex items-center gap-1 text-[#C6A36B]">
                        <Star className="h-3.5 w-3.5 fill-current" strokeWidth={1.75} />
                        <span>{movie.rating.toFixed(1)}</span>
                        {movie.voteCount > 0 && (
                          <span className="text-[#A39C94]">
                            ({movie.voteCount.toLocaleString("en-IN")})
                          </span>
                        )}
                      </span>
                    </>
                  )}
                </div>

                {overview && (
                  <div className="mt-4 max-w-[500px]">
                    <p className="font-sans text-[15px] leading-[1.6] text-[#F4EEE4]/88 lg:text-[16px]">
                      {displayOverview}
                    </p>
                    {isLongOverview && (
                      <button
                        type="button"
                        onClick={() => setSynopsisExpanded((v) => !v)}
                        className="mt-1.5 cursor-pointer font-sans text-[13px] font-medium text-[#C6A36B] transition-colors duration-200 hover:text-[#F4EEE4]"
                      >
                        {synopsisExpanded ? "Show less" : "Read more"}
                      </button>
                    )}
                  </div>
                )}

                <div className="mt-7 flex flex-wrap items-center gap-4">
                  {trailerPath && <WatchTrailerButton movie={{
                    title: movie.title,
                    poster: movie.poster,
                    backdrop: movie.backdrop,
                    localTrailerSrc: trailerPath,
                  }} />}
                  {isBookable ? (
                    <Link
                      href={bookingHref}
                      className="group cv-focus-ring inline-flex h-[56px] items-center justify-center gap-3 rounded-[7px] bg-[#650E24] px-8 font-sans text-[16px] font-semibold text-[#F4EEE4] transition-colors duration-200 hover:bg-[#7f122e]"
                    >
                      <span>Select Cinema &amp; Showtimes</span>
                      <ArrowRight
                        className="h-4 w-4 shrink-0 transition-transform duration-200 group-hover:translate-x-1"
                        strokeWidth={2}
                      />
                    </Link>
                  ) : (
                    <button
                      type="button"
                      disabled
                      className="inline-flex h-[56px] cursor-not-allowed items-center justify-center gap-3 rounded-[7px] border border-[#C6A36B]/35 bg-[#141414] px-8 font-sans text-[15px] font-medium text-[#A39C94]"
                    >
                      <span>
                        {movie.releaseDate && isUpcoming
                          ? `Releasing ${formatReleaseDate(movie.releaseDate)}`
                          : "Bookings Not Open"}
                      </span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Mobile Composition: Full-width backdrop at top, details naturally below */}
          <div className="md:hidden">
            <div className="relative aspect-[4/4.3] max-h-[58svh] w-full overflow-hidden">
              {backdropSrc && (
                <Image
                  src={backdropSrc}
                  alt={movie.title}
                  fill
                  priority
                  unoptimized
                  sizes="100vw"
                  className="object-cover object-top"
                />
              )}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 top-0 h-24"
                style={{
                  background:
                    "linear-gradient(180deg, rgba(8,8,8,0.65) 0%, transparent 100%)",
                }}
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 bottom-0 h-32"
                style={{
                  background:
                    "linear-gradient(0deg, #080808 0%, rgba(8,8,8,0.72) 48%, transparent 100%)",
                }}
              />
            </div>

            <div className="relative z-10 -mt-10 px-4">
              <p className="font-sans text-[11px] font-semibold tracking-[0.26em] text-[#C6A36B] uppercase">
                {statusLabel}
              </p>

              {movie.logo ? (
                <div className="relative mt-2 h-[76px] w-full max-w-[260px]">
                  <Image
                    src={movie.logo}
                    alt={movie.title}
                    fill
                    priority
                    unoptimized
                    sizes="260px"
                    className="object-contain object-left"
                  />
                </div>
              ) : (
                <h1
                  className="mt-2 text-[clamp(30px,8vw,40px)] leading-[1.05] font-semibold text-[#F4EEE4]"
                  data-cv-serif=""
                >
                  {movie.title}
                </h1>
              )}

              <div className="mt-2.5 flex flex-wrap items-center gap-x-2 gap-y-1 font-sans text-[13px] font-medium text-[#F4EEE4]/90">
                {metadataParts.map((part, idx) => (
                  <React.Fragment key={part}>
                    {idx > 0 && (
                      <span aria-hidden="true" className="text-[#F4EEE4]/45">
                        •
                      </span>
                    )}
                    <span>{part}</span>
                  </React.Fragment>
                ))}
                {movie.rating !== null && movie.rating > 0 && (
                  <>
                    <span aria-hidden="true" className="text-[#F4EEE4]/45">
                      •
                    </span>
                    <span className="inline-flex items-center gap-1 text-[#C6A36B]">
                      <Star className="h-3.5 w-3.5 fill-current" strokeWidth={1.75} />
                      <span>{movie.rating.toFixed(1)}</span>
                    </span>
                  </>
                )}
              </div>

              {overview && (
                <div className="mt-3">
                  <p className="font-sans text-[14px] leading-[1.58] text-[#F4EEE4]/88">
                    {displayOverview}
                  </p>
                  {isLongOverview && (
                    <button
                      type="button"
                      onClick={() => setSynopsisExpanded((v) => !v)}
                      className="mt-1.5 cursor-pointer font-sans text-[13px] font-medium text-[#C6A36B]"
                    >
                      {synopsisExpanded ? "Show less" : "Read more"}
                    </button>
                  )}
                </div>
              )}
              {trailerPath && <WatchTrailerButton movie={{
                    title: movie.title,
                    poster: movie.poster,
                    backdrop: movie.backdrop,
                    localTrailerSrc: trailerPath,
                  }} />}
            </div>
          </div>
        </section>

        {/* Cast & Crew Carousel */}
        {castEntries.length > 0 && (
          <section className="px-4 pt-8 sm:px-5 md:pt-6 lg:px-[4%]">
            <div className="mb-5 flex items-center justify-between gap-4">
              <h2
                className="text-[28px] leading-tight font-semibold text-[#F4EEE4] md:text-[36px] lg:text-[40px]"
                data-cv-serif=""
              >
                Cast &amp; Crew
              </h2>

              {(canScrollPrev || canScrollNext) && (
                <div className="hidden items-center gap-2 md:flex">
                  <button
                    type="button"
                    onClick={() => scrollCastBy(-1)}
                    disabled={!canScrollPrev}
                    aria-label="Scroll cast left"
                    className="cv-focus-ring inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-full border border-[#F4EEE4]/20 text-[#F4EEE4]/85 transition-colors hover:border-[#C6A36B]/70 hover:text-white disabled:cursor-default disabled:opacity-30"
                  >
                    <ChevronLeft className="h-5 w-5" strokeWidth={1.75} />
                  </button>
                  <button
                    type="button"
                    onClick={() => scrollCastBy(1)}
                    disabled={!canScrollNext}
                    aria-label="Scroll cast right"
                    className="cv-focus-ring inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-full border border-[#F4EEE4]/20 text-[#F4EEE4]/85 transition-colors hover:border-[#C6A36B]/70 hover:text-white disabled:cursor-default disabled:opacity-30"
                  >
                    <ChevronRight className="h-5 w-5" strokeWidth={1.75} />
                  </button>
                </div>
              )}
            </div>

            <div
              ref={castCarouselRef}
              onScroll={updateCastOverflow}
              className="no-scrollbar flex snap-x snap-mandatory gap-4 overflow-x-auto pb-2 md:gap-7 lg:gap-8"
            >
              {castEntries.map((person) => (
                <div
                  key={person.key}
                  className="flex w-[86px] shrink-0 snap-start flex-col items-center text-center sm:w-[104px] md:w-[132px] lg:w-[146px]"
                >
                  <div className="relative h-[82px] w-[82px] overflow-hidden rounded-full border border-[#F4EEE4]/15 bg-[#141414] sm:h-[96px] sm:w-[96px] md:h-[126px] md:w-[126px] lg:h-[140px] lg:w-[140px]">
                    {person.profileImage ? (
                      <Image
                        src={person.profileImage}
                        alt={person.name}
                        fill
                        unoptimized
                        loading="lazy"
                        sizes="(max-width: 768px) 84px, 140px"
                        className="object-cover object-top"
                      />
                    ) : (
                      <div
                        className="flex h-full w-full items-center justify-center text-[20px] font-medium text-[#C6A36B] md:text-[26px]"
                        data-cv-serif=""
                      >
                        {getInitials(person.name)}
                      </div>
                    )}
                  </div>
                  <p className="mt-2.5 line-clamp-2 font-sans text-[12px] leading-snug font-semibold text-[#F4EEE4] md:text-[14px]">
                    {person.name}
                  </p>
                  <p className="mt-0.5 line-clamp-2 font-sans text-[11px] leading-snug text-[#A39C94] md:text-[12px]">
                    {person.role}
                  </p>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Available Formats (rendered strictly from real screening data) */}
        <section className="px-4 pt-8 sm:px-5 md:pt-10 lg:px-[4%]">
          <h2
            className="text-[24px] leading-tight font-semibold text-[#F4EEE4] md:text-[32px]"
            data-cv-serif=""
          >
            Available formats
          </h2>

          {availableFormats.length > 0 ? (
            <div className="mt-4 flex flex-wrap gap-2.5 md:gap-3">
              {availableFormats.map((format) => (
                <span
                  key={format}
                  className="inline-flex min-h-[40px] items-center justify-center rounded-[6px] border border-[#F4EEE4]/35 px-5 font-sans text-[14px] font-medium tracking-[0.04em] text-[#F4EEE4] md:min-h-[44px] md:px-6 md:text-[15px]"
                >
                  {format}
                </span>
              ))}
            </div>
          ) : (
            <p className="mt-3 font-sans text-[14px] text-[#A39C94]">
              {isUpcoming && movie.releaseDate
                ? `Showtime formats will be announced closer to ${formatReleaseDate(movie.releaseDate)}.`
                : "No active screenings scheduled for this film yet."}
            </p>
          )}
        </section>
      </main>

      {/* Mobile Sticky Bottom Booking Button */}
      <div
        className="fixed inset-x-0 bottom-0 z-30 border-t border-[#C6A36B]/20 bg-[#080808]/95 px-4 pt-3 backdrop-blur-md md:hidden"
        style={{ paddingBottom: "calc(12px + env(safe-area-inset-bottom))" }}
      >
        {isBookable ? (
          <Link
            href={bookingHref}
            className="group flex min-h-[52px] w-full items-center justify-center gap-2.5 rounded-[7px] bg-[#650E24] px-5 font-sans text-[15px] font-semibold text-[#F4EEE4] transition-colors active:bg-[#7f122e]"
          >
            <span>Select Cinema &amp; Showtimes</span>
            <ArrowRight className="h-4 w-4 shrink-0" strokeWidth={2} />
          </Link>
        ) : (
          <button
            type="button"
            disabled
            className="flex min-h-[52px] w-full cursor-not-allowed items-center justify-center rounded-[7px] border border-[#C6A36B]/35 bg-[#141414] px-5 font-sans text-[14px] font-medium text-[#A39C94]"
          >
            <span>
              {movie.releaseDate && isUpcoming
                ? `Releasing ${formatReleaseDate(movie.releaseDate)}`
                : "Bookings Not Open"}
            </span>
          </button>
        )}
      </div>

      {/* Shared Explore Films / Search Overlay */}
      <ExploreFilmsOverlay
        open={exploreOpen}
        movies={FEATURED_MOVIES}
        activeMovieId={bookingMovieId}
        onSelectMovie={(idx) => {
          const selected = FEATURED_MOVIES[idx];
          if (selected) {
            setExploreOpen(false);
            router.push(`/movies/${encodeURIComponent(selected.id)}`);
          }
        }}
        onSelectCatalogueMovie={(selected) => {
          setExploreOpen(false);
          router.push(`/movies/${encodeURIComponent(selected.slug)}`);
        }}
        onClose={() => setExploreOpen(false)}
      />
    </div>
  );
}
