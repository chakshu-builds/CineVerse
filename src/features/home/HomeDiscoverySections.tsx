"use client";

import { useRouteIntent } from "@/hooks/useRouteIntent";
import { getTrailerPath } from "@/lib/media/trailers";

import Image from "next/image";

import dynamic from "next/dynamic";

import { useScrollBounds } from "@/hooks/useScroll";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import gsap from "gsap";
import { ArrowUpRight, ChevronLeft, ChevronRight } from "lucide-react";
import { CineVerseLogo } from "@/components/brand/CineVerseLogo";
import { APP_CONFIG } from "@/config/app";
import { FEATURED_MOVIES } from "@/features/movies/featuredMovies";
import {
  type ExploreCategoryKey,
} from "@/features/movies/ExploreFilmsOverlay";
import { MovieCarousel } from "@/features/home/MovieCarousel";
import {
  getComingSoonSection,
  getMovieBySlugOrId,
  getMoviesSection,
  getPopularInIndiaSection,
  getTrendingSection,
  getYouMightLikeSection,
  type CatalogueMovie,
} from "@/features/movies/catalogue";
import {
  loadDiscoveryHistory,
  recordExploredMovie,
  type DiscoveryHistory,
  type HomeMovieItem,
} from "@/features/home/homeCatalogue";

const ExploreFilmsOverlay = dynamic(() => import("@/features/movies/ExploreFilmsOverlay").then(module => module.ExploreFilmsOverlay));

function toHomeItem(m: CatalogueMovie): HomeMovieItem {
  const primaryLang =
    m.languages[0] ??
    (m.originalLanguage === "hi"
      ? "Hindi"
      : m.originalLanguage === "te"
        ? "Telugu"
        : m.originalLanguage === "ta"
          ? "Tamil"
          : m.originalLanguage === "kn"
            ? "Kannada"
            : m.originalLanguage === "ml"
              ? "Malayalam"
              : "English");
  const featuredIdx = m.localId
    ? FEATURED_MOVIES.findIndex((f) => f.id === m.localId)
    : -1;
  return {
    id: m.localId ?? m.slug,
    trailerPath: getTrailerPath(m.localId ?? m.slug, m.localTrailerSrc),
    title: m.title,
    posterSrc: m.poster ?? m.backdrop ?? "",
    backdropSrc: m.backdrop ?? m.poster ?? "",
    genre: m.genres.slice(0, 2).join(" · "),
    language: primaryLang,
    region:
      m.category === "bollywood" || m.category === "south-indian"
        ? "india"
        : "global",
    availability: m.bookable ? "screening" : undefined,
    featuredIndex: featuredIdx >= 0 ? featuredIdx : undefined,
  };
}

function formatReleaseDate(iso: string | null): string {
  if (!iso) return "Release date TBA";
  const parsed = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) return iso;
  return parsed.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

export function HomeDiscoverySections({
  onSelectHeroMovie,
}: {
  onSelectHeroMovie?: (movie: CatalogueMovie) => void;
} = {}) {
  const router = useRouter();
  const prefetch = useRouteIntent();
  const [history, setHistory] = useState<DiscoveryHistory>({
    lastExploredId: null,
    recentIds: [],
    preferredGenres: [],
  });
  const [exploreState, setExploreState] = useState<{
    open: boolean;
    category: ExploreCategoryKey;
    query: string;
  }>({
    open: false,
    category: "all",
    query: "",
  });

  const openTrailerForItem = (item: HomeMovieItem) => {
    const entry = getMovieBySlugOrId(item.id);
    if (entry && onSelectHeroMovie) {
      setHistory(recordExploredMovie(item));
      onSelectHeroMovie(entry);
    }
  };

  const showcaseSectionRef = useRef<HTMLElement | null>(null);
  const showcaseBgRef = useRef<HTMLDivElement | null>(null);
  const showcaseCopyRef = useRef<HTMLDivElement | null>(null);

  const moviesSectionRef = useRef<HTMLElement | null>(null);
  const moviesTrackRef = useRef<HTMLDivElement | null>(null);
  const { canPrev: moviesCanPrev, canNext: moviesCanNext, update: updateMoviesScroll } = useScrollBounds(moviesTrackRef);

  // One-time subtle scroll entrance for Movies section cards (respects prefers-reduced-motion)
  useEffect(() => {
    const section = moviesSectionRef.current;
    const track = moviesTrackRef.current;
    if (!section || !track) return;

    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (prefersReduced) return;

    const cards = Array.from(track.children);
    let revealed = false;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting || revealed) return;
        revealed = true;
        gsap.fromTo(
          cards,
          { opacity: 0, y: 18 },
          {
            opacity: 1,
            y: 0,
            duration: 0.5,
            stagger: 0.05,
            ease: "power2.out",
            clearProps: "transform",
          }
        );
      },
      { threshold: 0.15 }
    );
    observer.observe(section);

    return () => {
      observer.disconnect();
      gsap.killTweensOf(cards);
    };
  }, []);

  // Restore browser history after hydration.
  useEffect(() => {
    const id = window.requestAnimationFrame(() => {
      setHistory(loadDiscoveryHistory());
    });
    return () => window.cancelAnimationFrame(id);
  }, []);

  // Restrained cinematic motion for the 3D auditorium showcase (respects prefers-reduced-motion)
  useEffect(() => {
    const section = showcaseSectionRef.current;
    const bg = showcaseBgRef.current;
    const copy = showcaseCopyRef.current;
    if (!section || !bg || !copy) return;

    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (prefersReduced) return;

    const children = Array.from(copy.children);
    gsap.set(children, { opacity: 0, y: 14 });

    let revealed = false;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting || revealed) return;
        revealed = true;
        gsap.to(bg, {
          scale: 1.035,
          duration: 1.6,
          ease: "power2.out",
        });
        gsap.to(children, {
          opacity: 1,
          y: 0,
          duration: 0.7,
          stagger: 0.09,
          ease: "power3.out",
        });
      },
      { threshold: 0.2 }
    );
    observer.observe(section);

    return () => {
      observer.disconnect();
      gsap.killTweensOf([bg, ...children]);
    };
  }, []);

  const openExplore = (
    category: ExploreCategoryKey = "all",
    query = ""
  ) => {
    setExploreState({ open: true, category, query });
  };

  const handleSelectItem = (item: HomeMovieItem) => {
    setHistory(recordExploredMovie(item));

    const entry = getMovieBySlugOrId(item.id);
    if (entry && onSelectHeroMovie) {
      onSelectHeroMovie(entry);
    } else if (item.featuredIndex !== undefined && item.availability === "screening") {
      router.push(`/book?movie=${encodeURIComponent(item.id)}`);
    } else {
      openExplore("all", item.title);
    }
  };

  // Wired directly to centralized TMDB catalogue selectors (zero runtime API calls)
  const moviesRow = useMemo(() => getMoviesSection(20).map(toHomeItem), []);

  const trendingRow = useMemo(() => getTrendingSection(10).map(toHomeItem), []);

  // Exclude featured movies and top trending IDs so You Might Like feels distinct
  const youMightLikeRow = useMemo(() => {
    const exclude = [
      "doomsday",
      "ramayana",
      "king",
      ...trendingRow.slice(0, 6).map((m) => m.id),
    ];
    return getYouMightLikeSection(history.preferredGenres, exclude, 8).map(toHomeItem);
  }, [history.preferredGenres, trendingRow]);

  const popularIndiaRow = useMemo(
    () => getPopularInIndiaSection(20).map(toHomeItem),
    []
  );

  // Strict future-date filter inside getComingSoonSection (never labels released titles as upcoming)
  const comingSoonCatalogue = useMemo(() => getComingSoonSection(6), []);

  const allHomeItems = useMemo(
    () => [...moviesRow, ...trendingRow, ...popularIndiaRow, ...youMightLikeRow],
    [moviesRow, trendingRow, popularIndiaRow, youMightLikeRow]
  );

  const lastExploredMovie = useMemo(
    () =>
      history.lastExploredId
        ? allHomeItems.find((m) => m.id === history.lastExploredId) ?? null
        : null,
    [allHomeItems, history.lastExploredId]
  );

  const becauseYouExploredRow = useMemo(() => {
    if (!lastExploredMovie) return [];
    const genres = lastExploredMovie.genre.split("·").map((g) => g.trim());
    const seen = new Set<string>([lastExploredMovie.id]);
    return allHomeItems
      .filter((m) => {
        if (seen.has(m.id)) return false;
        const mGenres = m.genre.split("·").map((g) => g.trim());
        const match =
          mGenres.some((g) => genres.includes(g)) ||
          m.language === lastExploredMovie.language;
        if (match) seen.add(m.id);
        return match;
      })
      .slice(0, 6);
  }, [allHomeItems, lastExploredMovie]);

  return (
    <div className="relative bg-[#080808] pt-0 text-[#F4EEE4]">
      {/* Movies — dedicated Phase 04 refined 2:3 portrait section */}
      <section
        ref={moviesSectionRef}
        id="catalogue-movies"
        aria-label="Movies"
        className="relative pt-3 pb-7 sm:pt-4 sm:pb-9 lg:pt-4 lg:pb-10"
      >
        <div className="mx-auto w-full px-4 sm:px-5 lg:px-[4%]">
          <div className="mb-4 flex items-baseline justify-between gap-4 sm:mb-5">
            <h2
              className="text-[26px] leading-[1.1] font-normal tracking-[0.005em] text-[#F4EEE4] sm:text-[32px] lg:text-[38px]"
              style={{ fontFamily: "Cambria, Georgia, serif" }}
            >
              Movies
            </h2>

            <button
              type="button"
              onClick={() => openExplore("all", "")}
              className="group cv-focus-ring inline-flex shrink-0 cursor-pointer items-center gap-1 font-sans text-[13px] font-medium text-[#C6A36B] transition-colors duration-200 hover:text-[#F4EEE4] sm:text-[14px]"
            >
              <span>View all</span>
              <ArrowUpRight
                className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-[2px] group-hover:-translate-y-[2px]"
                strokeWidth={1.75}
              />
            </button>
          </div>

          <div className="group/carousel relative">
            {moviesCanPrev && (
              <button
                type="button"
                onClick={() =>
                  moviesTrackRef.current?.scrollBy({
                    left: -Math.max(260, Math.round(moviesTrackRef.current.clientWidth * 0.82)),
                    behavior: "smooth",
                  })
                }
                aria-label="Scroll Movies left"
                className="cv-focus-ring absolute top-[40%] left-0 z-20 hidden h-11 w-11 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full border border-[#C6A36B]/40 bg-[#080808]/80 text-[#F4EEE4] opacity-0 transition-opacity duration-200 hover:border-[#C6A36B] focus-visible:opacity-100 group-hover/carousel:opacity-100 md:flex"
              >
                <ChevronLeft className="h-5 w-5" strokeWidth={1.75} />
              </button>
            )}

            {moviesCanNext && (
              <button
                type="button"
                onClick={() =>
                  moviesTrackRef.current?.scrollBy({
                    left: Math.max(260, Math.round(moviesTrackRef.current.clientWidth * 0.82)),
                    behavior: "smooth",
                  })
                }
                aria-label="Scroll Movies right"
                className="cv-focus-ring absolute top-[40%] right-0 z-20 hidden h-11 w-11 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full border border-[#C6A36B]/40 bg-[#080808]/80 text-[#F4EEE4] opacity-0 transition-opacity duration-200 hover:border-[#C6A36B] focus-visible:opacity-100 group-hover/carousel:opacity-100 md:flex"
              >
                <ChevronRight className="h-5 w-5" strokeWidth={1.75} />
              </button>
            )}

            <div
              ref={moviesTrackRef}
              onScroll={updateMoviesScroll}
              className="no-scrollbar flex snap-x snap-mandatory gap-[20px] overflow-x-auto pb-1"
            >
              {moviesRow.map((item) => {
                const primaryGenre = item.genre.split("·")[0]?.trim() ?? item.genre;
                const canBook = item.availability === "screening";
                return (
                  <div
                    key={`movies-${item.id}`}
                    className="group flex w-[42vw] shrink-0 snap-start flex-col sm:w-[calc((100%-60px)/4)] lg:w-[calc((100%-100px)/6)]"
                  >
                    <div className="relative aspect-[2/3] w-full overflow-hidden rounded-[8px] border border-[#C6A36B]/35 bg-[#141414] transition-colors duration-[280ms] ease-out group-hover:border-[#C6A36B]">
                      <button
                        type="button"
                        onClick={() => handleSelectItem(item)}
                        aria-label={item.title}
                        className="cv-focus-ring block h-full w-full cursor-pointer text-left"
                      >
                        <Image width={320} height={480} sizes="(max-width: 639px) 42vw, (max-width: 1023px) 25vw, 18vw"
                          src={item.posterSrc}
                          alt={item.title}
                          loading="lazy"
                          decoding="async"
                          className="h-full w-full object-cover transition-transform duration-[280ms] ease-out group-hover:scale-[1.04]"
                        />
                      </button>

                      {/* Subtle bottom gradient revealed on hover */}
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-x-0 bottom-0 h-2/5 bg-gradient-to-t from-black/82 via-black/32 to-transparent opacity-0 transition-opacity duration-[280ms] ease-out group-hover:opacity-100"
                      />

                      {/* Hover action: Book Tickets if screening, otherwise Watch Trailer if available */}
                      {canBook ? (
                        <button
                          type="button"
                          onPointerEnter={(event) => {
                            if (event.pointerType !== "touch") {
                              prefetch("/movies/" + encodeURIComponent(item.id) + "/showtimes");
                            }
                          }}
                          onFocus={() => prefetch("/movies/" + encodeURIComponent(item.id) + "/showtimes")}
                          onClick={(e) => {
                            e.stopPropagation();
                            router.push(`/movies/${encodeURIComponent(item.id)}/showtimes`);
                          }}
                          className="cv-focus-ring absolute inset-x-3 bottom-3 z-10 hidden h-10 translate-y-2 cursor-pointer items-center justify-center rounded-[5px] bg-[#650E24] font-sans text-[13px] font-semibold text-[#F4EEE4] opacity-0 transition-all duration-[280ms] ease-out hover:bg-[#851332] group-hover:translate-y-0 group-hover:opacity-100 md:inline-flex"
                        >
                          Book Tickets
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            openTrailerForItem(item);
                          }}
                          className="cv-focus-ring absolute inset-x-3 bottom-3 z-10 hidden h-9 translate-y-2 cursor-pointer items-center justify-center rounded-[5px] border border-[#C6A36B]/70 bg-[#080808]/85 font-sans text-[12px] font-medium text-[#F4EEE4] opacity-0 transition-all duration-[280ms] ease-out hover:border-[#650E24] hover:bg-[#650E24] group-hover:translate-y-0 group-hover:opacity-100 md:inline-flex"
                        >
                          Watch Trailer
                        </button>
                      )}
                    </div>

                    <div className="mt-3 min-w-0">
                      <h3
                        className="truncate text-[17px] leading-snug font-medium text-[#F4EEE4] sm:text-[18px] lg:text-[21px]"
                        style={{ fontFamily: "Cambria, Georgia, serif" }}
                      >
                        {item.title}
                      </h3>
                      <p className="mt-0.5 truncate font-sans text-[14px] text-[#A39C94] sm:text-[14.5px]">
                        {item.language} · {primaryGenre}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* Trending Now — 6 ranked portrait posters with solid champagne-gold serif numbers & subtle burgundy gradient */}
      <div
        style={{
          background:
            "linear-gradient(180deg, #080808 0%, rgba(101, 14, 36, 0.18) 35%, rgba(101, 14, 36, 0.14) 72%, #080808 100%)",
        }}
      >
        <MovieCarousel
          id="trending"
          title="Trending Now"
          items={trendingRow}
          variant="portrait"
          ranked
          onSelectItem={handleSelectItem}
          onWatchTrailer={openTrailerForItem}
          onViewAll={() => openExplore("trending", "")}
        />
      </div>

      {/* You Might Like — genuine 16:9 landscape backdrops only (no portrait cropping) */}
      <MovieCarousel
        id="you-might-like"
        title="You Might Like"
        items={youMightLikeRow}
        variant="landscape"
        onSelectItem={handleSelectItem}
        onWatchTrailer={openTrailerForItem}
        onViewAll={() => openExplore("all", "")}
      />

      {/* Popular in India — distinct portrait posters with title + metadata below */}
      <MovieCarousel
        id="popular-india"
        title="Popular in India"
        items={popularIndiaRow}
        variant="portrait"
        showMetaBelow
        onSelectItem={handleSelectItem}
        onWatchTrailer={openTrailerForItem}
        onViewAll={() => openExplore("all", "")}
      />

      {/* Dynamic Because You Explored (hidden when no browsing history exists) */}
      {lastExploredMovie && becauseYouExploredRow.length > 0 && (
        <MovieCarousel
          id="because-you-explored"
          title={`Because You Explored ${lastExploredMovie.title}`}
          items={becauseYouExploredRow}
          variant="portrait"
          showMetaBelow
          onSelectItem={handleSelectItem}
          onWatchTrailer={openTrailerForItem}
          onViewAll={() =>
            openExplore(
              "all",
              lastExploredMovie.genre.split("·")[0]?.trim() ?? ""
            )
          }
        />
      )}

      {/* 01. Coming Soon — strictly future TMDB release dates with formatted date beneath */}
      {comingSoonCatalogue.length > 0 && (
        <section
          id="coming-soon"
          aria-label="Coming Soon"
          className="py-7 sm:py-9 lg:py-10"
        >
          <div className="mx-auto w-full px-5 lg:px-[4%]">
            <div className="mb-4 flex items-baseline justify-between gap-4 sm:mb-5">
              <h2
                className="text-[28px] leading-[1.1] font-normal tracking-[0.005em] text-[#F4EEE4] sm:text-[34px] lg:text-[40px]"
                style={{ fontFamily: "Cambria, Georgia, serif" }}
              >
                Coming Soon
              </h2>

              <button
                type="button"
                onClick={() => openExplore("coming-soon", "")}
                className="cv-focus-ring inline-flex shrink-0 cursor-pointer items-center gap-1 font-sans text-[13px] font-medium text-[#C6A36B] transition-colors duration-200 hover:text-[#F4EEE4] sm:text-[14px]"
              >
                <span>View all</span>
                <ArrowUpRight className="h-3.5 w-3.5" strokeWidth={1.75} />
              </button>
            </div>

            <div className="no-scrollbar flex snap-x snap-mandatory gap-[18px] overflow-x-auto pb-1 sm:gap-[20px] lg:gap-[22px]">
              {comingSoonCatalogue.map((movie) => {
                const item = toHomeItem(movie);
                return (
                  <div
                    key={`coming-soon-${movie.slug}`}
                    className="flex w-[42vw] max-w-[240px] shrink-0 snap-start flex-col sm:w-[23vw] lg:w-[calc((100%-110px)/6)] lg:min-w-[175px]"
                  >
                    <button
                      type="button"
                      onClick={() => handleSelectItem(item)}
                      aria-label={movie.title}
                      className="group/card cv-focus-ring relative aspect-[2/3] w-full cursor-pointer overflow-hidden rounded-[6px] border border-[#C6A36B]/40 bg-[#141414] transition-[transform,border-color] duration-[250ms] ease-out hover:scale-[1.035] hover:border-[#C6A36B]"
                    >
                      <Image width={320} height={480} sizes="(max-width: 639px) 42vw, (max-width: 1023px) 25vw, 18vw"
                        src={movie.poster ?? ""}
                        alt={movie.title}
                        loading="lazy"
                        decoding="async"
                        className="h-full w-full object-cover object-center"
                      />
                    </button>

                    <div className="mt-3 min-w-0">
                      <h3
                        className="truncate text-[18px] leading-snug font-normal text-[#F4EEE4] sm:text-[20px] lg:text-[21px]"
                        style={{ fontFamily: "Cambria, Georgia, serif" }}
                      >
                        {movie.title}
                      </h3>
                      <p className="mt-0.5 truncate font-sans text-[13px] text-[#A39C94] sm:text-[14px]">
                        {formatReleaseDate(movie.releaseDate)}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {/* 02. Full-Width Cinema Showcase (no button, clean auditorium image) */}
      <section
        ref={showcaseSectionRef}
        aria-label="The CineVerse Experience"
        className="relative mt-4 h-[460px] w-full overflow-hidden sm:h-[500px] lg:h-[clamp(440px,34vw,680px)]"
      >
        {/* Clean auditorium showcase image via Next.js Image */}
        <div
          ref={showcaseBgRef}
          className="absolute inset-0 z-0 scale-100"
          style={{ willChange: "transform" }}
        >
          <Image
            src={APP_CONFIG.assets.auditoriumShowcase}
            alt="CineVerse Grand auditorium with burgundy seating and projection screen"
            fill
            unoptimized
            sizes="100vw"
            className="object-cover object-[center_38%] lg:object-right"
          />
        </div>

        {/* Subtle Desktop Left-Side Readability Gradient */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-[1] hidden lg:block"
          style={{
            background:
              "linear-gradient(90deg, rgba(8,8,8,0.88) 0%, rgba(8,8,8,0.62) 24%, rgba(8,8,8,0.22) 44%, transparent 64%)",
          }}
        />

        {/* Mobile Natural Dark Readability Gradient */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-[1] lg:hidden"
          style={{
            background:
              "linear-gradient(0deg, rgba(8,8,8,0.92) 0%, rgba(8,8,8,0.68) 40%, rgba(8,8,8,0.18) 72%, rgba(8,8,8,0.06) 100%)",
          }}
        />

        {/* Upper-Left Content (Desktop) / Lower Content (Mobile) */}
        <div className="relative z-10 mx-auto flex h-full w-full items-end px-5 pb-10 lg:items-start lg:px-[4%] lg:pt-[clamp(48px,7vw,96px)] lg:pb-0">
          <div ref={showcaseCopyRef} className="max-w-[540px]">
            <div className="flex items-center gap-3.5">
              <span className="font-sans text-[12px] font-semibold tracking-[0.18em] text-[#C6A36B] uppercase sm:text-[14px] lg:text-[15px]">
                The CineVerse Experience
              </span>
              <span
                aria-hidden="true"
                className="h-px w-10 shrink-0 bg-[#C6A36B]/85"
              />
            </div>

            <h2
              className="mt-4 text-[34px] leading-[1.05] font-semibold tracking-[0.005em] text-[#F4EEE4] sm:text-[40px] lg:text-[clamp(44px,3.4vw,68px)]"
              style={{ fontFamily: "Cambria, Georgia, serif" }}
            >
              Experience Cinema.
              <br />
              Before You Book.
            </h2>

            <p className="mt-4 max-w-[490px] font-sans text-[15px] leading-[1.5] text-[#F4EEE4]/88 sm:text-[16px] lg:text-[19px]">
              Explore the auditorium and see the screen
              <br className="hidden sm:inline" /> from your seat before you book.
            </p>
          </div>
        </div>
      </section>

      {/* 04. Minimal Premium Footer (1px champagne-gold top divider) */}
      <footer className="w-full border-t border-[#C6A36B]/35 bg-[#080808]">
        <div className="mx-auto flex w-full flex-col items-start justify-between gap-6 px-5 py-8 lg:min-h-[120px] lg:flex-row lg:items-center lg:px-[4%] lg:py-0">
          <div className="shrink-0">
            <CineVerseLogo />
            <p className="mt-2 font-sans text-[10px] font-medium tracking-[0.24em] text-[#C6A36B] uppercase sm:text-[11px]">
              Beyond the Screen
            </p>
          </div>

          <nav
            aria-label="Footer Navigation"
            className="flex flex-wrap items-center gap-6 lg:gap-10"
            style={{ fontFamily: "Cambria, Georgia, serif" }}
          >
            <a
              href="#catalogue-movies"
              className="text-[18px] text-[#F4EEE4] transition-colors duration-200 hover:text-[#C6A36B] lg:text-[19px]"
            >
              Movies
            </a>
            <Link
              href="/my-bookings"
              className="text-[18px] text-[#F4EEE4] transition-colors duration-200 hover:text-[#C6A36B] lg:text-[19px]"
            >
              My Bookings
            </Link>
            <button
              type="button"
              onClick={() => openExplore("all", "")}
              className="cursor-pointer text-[18px] text-[#F4EEE4] transition-colors duration-200 hover:text-[#C6A36B] lg:text-[19px]"
            >
              Explore Films
            </button>
          </nav>

          <p className="shrink-0 font-sans text-[13px] text-[#A39C94]">
            © {new Date().getFullYear()} CineVerse
          </p>
        </div>
      </footer>

      {/* Shared Explore Films Experience */}
      {exploreState.open && (
        <ExploreFilmsOverlay
          open={exploreState.open}
          movies={FEATURED_MOVIES}
          activeMovieId={FEATURED_MOVIES[0].id}
          initialCategory={exploreState.category}
          initialQuery={exploreState.query}
          onSelectMovie={(idx) => {
            const movie = FEATURED_MOVIES[idx];
            if (movie) {
              const entry = getMovieBySlugOrId(movie.id);
              setHistory(recordExploredMovie({
                id: movie.id,
                title: movie.title,
                posterSrc: movie.cardSrc ?? movie.backdropSrc,
                backdropSrc: movie.backdropSrc,
                genre: movie.genre,
                language: movie.id === "doomsday" ? "English" : "Hindi",
                availability: movie.availability,
                featuredIndex: idx,
              }));
              if (entry && onSelectHeroMovie) {
                onSelectHeroMovie(entry);
              } else {
                router.push(`/book?movie=${encodeURIComponent(movie.id)}`);
              }
            }
          }}
          onSelectCatalogueMovie={(movie) => {
            setExploreState((prev) => ({ ...prev, open: false }));
            setHistory(recordExploredMovie(toHomeItem(movie)));
            onSelectHeroMovie?.(movie);
          }}
          onClose={() =>
            setExploreState((prev) => ({ ...prev, open: false }))
          }
        />
      )}
    </div>
  );
}
