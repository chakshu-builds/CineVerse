"use client";

import Image from "next/image";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, Search, X } from "lucide-react";
import { CineVerseLogo } from "@/components/brand/CineVerseLogo";
import type { FeaturedMovie } from "@/features/movies/featuredMovies";
import {
  getComingSoonSection,
  getMovieBySlugOrId,
  getTrendingSection,
  searchCatalogue,
  type CatalogueMovie,
} from "@/features/movies/catalogue";

export type ExploreCategoryKey =
  | "all"
  | "now-showing"
  | "coming-soon"
  | "trending"
  | "new-releases";

interface ExploreFilmsOverlayProps {
  open: boolean;
  movies: FeaturedMovie[];
  activeMovieId: string;
  onSelectMovie: (index: number) => void;
  onSelectCatalogueMovie?: (movie: CatalogueMovie) => void;
  onClose: () => void;
  autoFocusSearch?: boolean;
  initialQuery?: string;
  initialCategory?: ExploreCategoryKey;
}

type CategoryKey = ExploreCategoryKey;

interface CatalogueItem {
  id: string;
  title: string;
  posterSrc: string;
  genre?: string;
  availability?: "screening" | "upcoming";
  backdropSrc?: string;
  featuredIndex?: number;
  section: "trending" | "new-releases";
}

const CATEGORIES: Array<{ id: CategoryKey; label: string }> = [
  { id: "all", label: "All Films" },
  { id: "now-showing", label: "Now Showing" },
  { id: "coming-soon", label: "Coming Soon" },
  { id: "trending", label: "Trending" },
  { id: "new-releases", label: "New Releases" },
];

const GRID_CLASSES =
  "grid grid-cols-2 gap-3.5 sm:grid-cols-3 sm:gap-4 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-7";

function PosterTile({
  item,
  isSelected,
  onSelect,
}: {
  item: CatalogueItem;
  isSelected: boolean;
  onSelect: () => void;
}) {
  return (
    <div
      className={`group relative aspect-[2/3] w-full overflow-hidden rounded-[10px] border bg-[#141414] transition-[border-color] duration-[250ms] ${
        isSelected
          ? "border-[#C6A36B]"
          : "border-[#C6A36B]/30 hover:border-[#C6A36B]/85"
      }`}
    >
      <button
        type="button"
        onClick={onSelect}
        aria-label={`Select ${item.title}`}
        className="block h-full w-full cursor-pointer text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-[#C6A36B]"
      >
        <Image width={320} height={480} sizes="(max-width: 639px) 42vw, 180px"
          src={item.posterSrc}
          alt={item.title}
          loading="lazy"
          decoding="async"
          className="h-full w-full object-cover transition-transform duration-[250ms] ease-out group-hover:scale-[1.025]"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-2/5 bg-gradient-to-t from-black/80 via-black/25 to-transparent opacity-0 transition-opacity duration-[250ms] group-hover:opacity-100"
        />
        <span className="pointer-events-none absolute inset-x-3 bottom-3 font-sans text-[12px] font-medium leading-tight text-[#F4EEE4] opacity-0 transition-opacity duration-[250ms] group-hover:opacity-100">
          {item.title}
        </span>
      </button>
    </div>
  );
}

export function ExploreFilmsOverlay({
  open,
  movies,
  activeMovieId,
  onSelectMovie,
  onSelectCatalogueMovie,
  onClose,
  autoFocusSearch = true,
  initialQuery = "",
  initialCategory = "all",
}: ExploreFilmsOverlayProps) {
  const [query, setQuery] = useState(initialQuery);
  const [activeCategory, setActiveCategory] = useState<CategoryKey>(initialCategory);
  const inputRef = useRef<HTMLInputElement | null>(null);

  // Build unified catalogue strictly from centralized TMDB catalogue (no duplicate data)
  const catalogue = useMemo<CatalogueItem[]>(() => {
    const trendingSlugs = new Set(getTrendingSection(15).map((m) => m.slug));
    const comingSoonSlugs = new Set(getComingSoonSection(12).map((m) => m.slug));

    return searchCatalogue("").map((m) => {
      const featuredIndex = m.localId
        ? movies.findIndex((f) => f.id === m.localId)
        : -1;
      const isComingSoon = comingSoonSlugs.has(m.slug);
      return {
        id: m.localId ?? m.slug,
        title: m.title,
        posterSrc: m.poster ?? m.backdrop ?? "",
        genre: m.genres.join(" · "),
        availability: m.bookable ? "screening" : isComingSoon ? "upcoming" : undefined,
        backdropSrc: m.backdrop ?? undefined,
        featuredIndex: featuredIndex >= 0 ? featuredIndex : undefined,
        section: trendingSlugs.has(m.slug) ? "trending" : "new-releases",
      };
    });
  }, [movies]);

  useEffect(() => {
    if (!open) return;

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const previousFocus = document.activeElement;
    if (autoFocusSearch && !window.matchMedia("(pointer: coarse)").matches) {
      inputRef.current?.focus({ preventScroll: true });
    }

    return () => {
      document.body.style.overflow = prevOverflow;
      if (previousFocus instanceof HTMLElement) previousFocus.focus({ preventScroll: true });
    };
  }, [open, autoFocusSearch]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  const normalizedQuery = query.trim().toLowerCase();

  const filteredItems = useMemo(() => {
    const matchingSlugs = new Set(
      searchCatalogue(normalizedQuery).map((m) => m.localId ?? m.slug)
    );
    return catalogue.filter((item) => {
      if (activeCategory === "now-showing" && item.availability !== "screening") {
        return false;
      }
      if (activeCategory === "coming-soon" && item.availability !== "upcoming") {
        return false;
      }
      if (activeCategory === "trending" && item.section !== "trending") {
        return false;
      }
      if (activeCategory === "new-releases" && item.section !== "new-releases") {
        return false;
      }
      if (!normalizedQuery) return true;
      return matchingSlugs.has(item.id);
    });
  }, [catalogue, activeCategory, normalizedQuery]);

  const trendingRow = useMemo(
    () => catalogue.filter((i) => i.section === "trending").slice(0, 7),
    [catalogue]
  );
  const newReleasesRow = useMemo(
    () => catalogue.filter((i) => i.section === "new-releases").slice(0, 14),
    [catalogue]
  );

  if (!open) return null;

  const showGroupedRows = activeCategory === "all" && !normalizedQuery;

  const handleCardSelect = (item: CatalogueItem) => {
    const entry = getMovieBySlugOrId(item.id);
    if (entry && onSelectCatalogueMovie) {
      onSelectCatalogueMovie(entry);
      onClose();
      return;
    }
    if (item.featuredIndex !== undefined) {
      onSelectMovie(item.featuredIndex);
      onClose();
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Explore Films"
      className="fixed inset-0 z-[90] flex max-h-dvh w-full flex-col overflow-hidden bg-[#080808] text-[#F4EEE4]"
      style={{
        paddingTop: "env(safe-area-inset-top)",
        paddingBottom: "env(safe-area-inset-bottom)",
      }}
    >
      {/* Seamless full-width dark burgundy-to-obsidian gradient */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "linear-gradient(180deg, rgba(101, 14, 36, 0.36) 0%, rgba(101, 14, 36, 0.14) 28%, #080808 66%)",
        }}
      />

      {/* Minimal Header (existing CineVerse logo + Close button only) */}
      <header className="relative z-20 flex h-14 shrink-0 items-center justify-between px-4 sm:h-[58px] sm:px-8 lg:px-12">
        <button
          type="button"
          onClick={onClose}
          className="cv-focus-ring cursor-pointer"
          aria-label="Return to homepage"
        >
          <CineVerseLogo />
        </button>

        <button
          type="button"
          onClick={onClose}
          aria-label="Close Explore Films"
          className="inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-full border border-[#C6A36B]/35 bg-black/35 text-[#F4EEE4]/90 transition-colors duration-[250ms] hover:border-[#C6A36B] hover:text-[#C6A36B] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#C6A36B]"
        >
          <X className="h-4 w-4" strokeWidth={1.75} />
        </button>
      </header>

      {/* Scrollable Content */}
      <div className="no-scrollbar relative z-10 flex-1 overflow-y-auto px-4 pt-1 pb-14 sm:px-8 lg:px-12">
        <div className="mx-auto max-w-[1440px]">
          {/* Centered Editorial Heading + Golden Search Bar + Category Pills */}
          <div className="flex flex-col items-center text-center">
            <h1 className="font-display text-[clamp(2.5rem,5.2vw,4.25rem)] font-medium leading-[1.04] tracking-[0.01em] text-[#F4EEE4]">
              Explore{" "}
              <span className="italic text-[#C6A36B]">Films</span>
            </h1>
            <p className="mt-2 max-w-lg font-sans text-sm text-[#F4EEE4]/80 sm:text-[15px]">
              Discover trailers, new releases, and timeless classics.
            </p>

            {/* Centered Search Bar with Thin Golden Boundary */}
            <div className="mt-5 flex w-full max-w-[680px] items-center rounded-full border border-[#C6A36B]/80 bg-[#120B0E]/85 px-5 transition-colors duration-[250ms] focus-within:border-[#C6A36B]">
              <Search
                className="h-4 w-4 shrink-0 text-[#F4EEE4]/80"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <input
                ref={inputRef}
              aria-label="Search movies"
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search movies or genres..."
                aria-label="Search movies or genres"
                className="h-12 w-full bg-transparent px-3.5 font-sans text-sm text-[#F4EEE4] placeholder:text-[#A39C94]/85 focus:outline-none sm:h-[52px] sm:text-[15px]"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => {
                    setQuery("");
                    inputRef.current?.focus();
                  }}
                  aria-label="Clear search"
                  className="inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-full text-[#A39C94] transition-colors hover:text-[#F4EEE4]"
                >
                  <X className="h-4 w-4" strokeWidth={1.75} />
                </button>
              )}
            </div>

            {/* Category Filter Pills */}
            <div
              role="tablist"
              aria-label="Film categories"
              className="mt-4 flex flex-wrap items-center justify-center gap-2.5"
            >
              {CATEGORIES.map((category) => {
                const active = activeCategory === category.id;
                return (
                  <button
                    key={category.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setActiveCategory(category.id)}
                    className={`cursor-pointer rounded-full px-4 py-1.5 font-sans text-xs font-medium transition-colors duration-[250ms] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#C6A36B] sm:px-5 sm:py-2 ${
                      active
                        ? "bg-[#E2C285] text-[#080808]"
                        : "border border-[#C6A36B]/30 bg-[#140E11]/80 text-[#F4EEE4]/85 hover:border-[#C6A36B]/75 hover:text-[#F4EEE4]"
                    }`}
                  >
                    {category.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Catalogue Sections */}
          <div className="mt-7 sm:mt-8">
            {showGroupedRows ? (
              <>
                <section aria-label="Trending Now">
                  <div className="mb-4 flex items-baseline justify-between">
                    <h2 className="font-display text-2xl font-medium text-[#F4EEE4] sm:text-[1.75rem]">
                      Trending Now
                    </h2>
                    <button
                      type="button"
                      onClick={() => setActiveCategory("trending")}
                      className="inline-flex cursor-pointer items-center gap-1 font-sans text-xs text-[#F4EEE4]/80 transition-colors hover:text-[#C6A36B]"
                    >
                      <span>View All</span>
                      <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.75} />
                    </button>
                  </div>
                  <div className={GRID_CLASSES}>
                    {trendingRow.map((item) => (
                      <PosterTile
                        key={item.id}
                        item={item}
                        isSelected={item.id === activeMovieId}
                        onSelect={() => handleCardSelect(item)}
                      />
                    ))}
                  </div>
                </section>

                <section aria-label="New Releases" className="mt-10 sm:mt-12">
                  <div className="mb-4 flex items-baseline justify-between">
                    <h2 className="font-display text-2xl font-medium text-[#F4EEE4] sm:text-[1.75rem]">
                      New Releases
                    </h2>
                    <button
                      type="button"
                      onClick={() => setActiveCategory("new-releases")}
                      className="inline-flex cursor-pointer items-center gap-1 font-sans text-xs text-[#F4EEE4]/80 transition-colors hover:text-[#C6A36B]"
                    >
                      <span>View All</span>
                      <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.75} />
                    </button>
                  </div>
                  <div className={GRID_CLASSES}>
                    {newReleasesRow.map((item) => (
                      <PosterTile
                        key={item.id}
                        item={item}
                        isSelected={item.id === activeMovieId}
                        onSelect={() => handleCardSelect(item)}
                      />
                    ))}
                  </div>
                </section>
              </>
            ) : filteredItems.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-20 text-center">
                <p className="font-display text-3xl text-[#F4EEE4]">
                  No films found
                </p>
                <p className="mt-2 max-w-md font-sans text-sm text-[#A39C94]">
                  {normalizedQuery
                    ? `No movies matched "${query}". Try searching by title or genre.`
                    : "No films are currently available in this category."}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setQuery("");
                    setActiveCategory("all");
                    inputRef.current?.focus();
                  }}
                  className="mt-6 cursor-pointer rounded-full border border-[#C6A36B]/60 px-5 py-2 font-sans text-xs font-medium text-[#C6A36B] transition-colors hover:bg-[#C6A36B] hover:text-[#080808]"
                >
                  Reset filters
                </button>
              </div>
            ) : (
              <section
                aria-label={
                  CATEGORIES.find((c) => c.id === activeCategory)?.label ??
                  "Results"
                }
              >
                <div className="mb-4 flex items-baseline justify-between">
                  <h2 className="font-display text-2xl font-medium text-[#F4EEE4] sm:text-[1.75rem]">
                    {CATEGORIES.find((c) => c.id === activeCategory)?.label}
                  </h2>
                  <span className="font-sans text-xs text-[#A39C94]">
                    {filteredItems.length}{" "}
                    {filteredItems.length === 1 ? "film" : "films"}
                  </span>
                </div>
                <div className={GRID_CLASSES}>
                  {filteredItems.map((item) => (
                    <PosterTile
                      key={item.id}
                      item={item}
                      isSelected={item.id === activeMovieId}
                      onSelect={() => handleCardSelect(item)}
                    />
                  ))}
                </div>
              </section>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
