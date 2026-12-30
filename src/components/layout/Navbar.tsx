"use client";

import { useScrolledPast } from "@/hooks/useScroll";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ChevronDown,
  MapPin,
  Maximize2,
  Menu,
  Minimize2,
  Search,
  User,
  X,
} from "lucide-react";
import { CineVerseLogo } from "@/components/brand/CineVerseLogo";
import type { FeaturedMovie } from "@/features/movies/featuredMovies";

interface NavbarProps {
  movies: FeaturedMovie[];
  activeMovieId: string;
  onSelectMovie: (index: number) => void;
  isFullscreen: boolean;
  onToggleFullscreen: () => void;
}

const CITY_OPTIONS = [
  { id: "mumbai", label: "Mumbai", venue: "CineVerse Grand" },
] as const;

export function Navbar({
  movies,
  activeMovieId,
  onSelectMovie,
  isFullscreen,
  onToggleFullscreen,
}: NavbarProps) {
  const router = useRouter();
  const scrolled = useScrolledPast(36);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [cityOpen, setCityOpen] = useState(false);
  const [selectedCity] = useState(CITY_OPTIONS[0]);

  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const searchWrapRef = useRef<HTMLDivElement | null>(null);
  const cityWrapRef = useRef<HTMLDivElement | null>(null);

  // Lock body scroll while mobile drawer is open
  useEffect(() => {
    if (!mobileOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [mobileOpen]);

  // Focus search input when opened
  useEffect(() => {
    if (!searchOpen) return;
    const timer = window.setTimeout(() => searchInputRef.current?.focus(), 40);
    return () => window.clearTimeout(timer);
  }, [searchOpen]);

  // Close popovers / drawer on Escape and outside click
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setSearchOpen(false);
        setCityOpen(false);
        setMobileOpen(false);
      }
    };
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node;
      if (searchWrapRef.current && !searchWrapRef.current.contains(target)) {
        setSearchOpen(false);
      }
      if (cityWrapRef.current && !cityWrapRef.current.contains(target)) {
        setCityOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("pointerdown", onPointerDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("pointerdown", onPointerDown);
    };
  }, []);

  const filteredMovies = movies.filter((m) => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      m.title.toLowerCase().includes(q) ||
      m.genre.toLowerCase().includes(q) ||
      m.subtitle.toLowerCase().includes(q)
    );
  });

  const accountHref = "/my-bookings";
  const accountLabel = "My Bookings";

  const cinemaHref = `/book?movie=${encodeURIComponent(activeMovieId)}`;

  const navLinkClass =
    "cv-focus-ring relative py-1 font-sans text-[13.5px] font-medium tracking-[0.02em] text-ivory/80 transition-colors duration-200 hover:text-ivory after:absolute after:inset-x-0 after:-bottom-1 after:h-[1.5px] after:origin-left after:scale-x-0 after:bg-gold after:transition-transform after:duration-200 hover:after:scale-x-100";

  return (
    <>
      <header
        className={`fixed inset-x-0 top-0 z-40 transition-colors duration-300 ease-standard ${
          scrolled
            ? "border-b border-ivory/10 bg-obsidian/92 backdrop-blur-md"
            : "bg-gradient-to-b from-obsidian/70 via-obsidian/28 to-transparent"
        }`}
        style={{ paddingTop: "env(safe-area-inset-top)" }}
      >
        <div className="mx-auto flex h-14 max-w-[1600px] items-center justify-between px-4 sm:h-16 sm:px-7 lg:h-[76px] lg:px-10">
          {/* Left: CineVerse Brand Logo */}
          <a
            href="#top"
            className="cv-focus-ring flex shrink-0 items-center text-ivory"
            aria-label="CineVerse Home"
          >
            <span className="hidden sm:inline-flex">
              <CineVerseLogo />
            </span>
            <span className="inline-flex sm:hidden">
              <CineVerseLogo compact />
            </span>
          </a>

          {/* Centre: Desktop Navigation Links */}
          <nav
            aria-label="Primary Navigation"
            className="hidden items-center gap-8 lg:flex xl:gap-11"
          >
            <a
              href="#movies"
              className={`${navLinkClass} text-ivory after:scale-x-100`}
            >
              Movies
            </a>
            <Link href={cinemaHref} className={navLinkClass}>
              Cinemas
            </Link>
            <Link href={cinemaHref} className={navLinkClass}>
              Experiences
            </Link>
            <Link href="/my-bookings" className={navLinkClass}>
              My Bookings
            </Link>
          </nav>

          {/* Right: Desktop Utility Controls */}
          <div className="hidden items-center gap-3.5 lg:flex">
            {/* Search Popover */}
            <div ref={searchWrapRef} className="relative">
              <button
                type="button"
                onClick={() => {
                  setSearchOpen((prev) => !prev);
                  setCityOpen(false);
                }}
                aria-label="Search films"
                aria-expanded={searchOpen}
                className="cv-focus-ring inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-full text-ivory/80 transition-colors duration-200 hover:bg-ivory/8 hover:text-ivory"
              >
                <Search className="h-4 w-4" strokeWidth={1.75} />
              </button>

              {searchOpen && (
                <div
                  role="dialog"
                  aria-label="Search films"
                  className="absolute right-0 top-12 w-80 rounded-[4px] border border-ivory/15 bg-charcoal/98 p-3 shadow-2xl backdrop-blur-md"
                >
                  <div className="flex items-center gap-2 border-b border-ivory/12 pb-2">
                    <Search className="h-3.5 w-3.5 text-stone" strokeWidth={1.75} />
                    <input
                      ref={searchInputRef}
                      type="search"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Search featured films..."
                      className="w-full bg-transparent font-sans text-sm text-ivory placeholder:text-stone/75 focus:outline-none"
                    />
                  </div>

                  <div className="mt-2 max-h-60 overflow-y-auto">
                    {filteredMovies.length === 0 ? (
                      <p className="px-2 py-3 text-xs text-stone">
                        No matching films found.
                      </p>
                    ) : (
                      filteredMovies.map((movie) => {
                        const movieIndex = movies.findIndex((m) => m.id === movie.id);
                        return (
                          <button
                            key={movie.id}
                            type="button"
                            onClick={() => {
                              onSelectMovie(movieIndex);
                              setSearchOpen(false);
                            }}
                            className="cv-focus-ring flex w-full cursor-pointer items-center justify-between gap-3 rounded-[2px] px-2 py-2.5 text-left transition-colors hover:bg-ivory/5"
                          >
                            <div>
                              <p className="font-sans text-sm font-medium text-ivory">
                                {movie.title}
                              </p>
                              <p className="font-sans text-[11px] text-stone">
                                {movie.genre}
                              </p>
                            </div>
                            <span className="shrink-0 text-[10px] font-medium tracking-[0.12em] text-gold uppercase">
                              {movie.availability === "screening" ? "Playing" : "Soon"}
                            </span>
                          </button>
                        );
                      })
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* City / Location Selector */}
            <div ref={cityWrapRef} className="relative">
              <button
                type="button"
                onClick={() => {
                  setCityOpen((prev) => !prev);
                  setSearchOpen(false);
                }}
                aria-expanded={cityOpen}
                aria-label="Select cinema location"
                className="cv-focus-ring inline-flex h-10 cursor-pointer items-center gap-1.5 rounded-full px-2.5 font-sans text-[13px] font-medium tracking-[0.01em] text-ivory/85 transition-colors duration-200 hover:bg-ivory/8 hover:text-ivory"
              >
                <MapPin className="h-4 w-4 text-gold" strokeWidth={1.75} />
                <span>{selectedCity.label}</span>
                <ChevronDown className="h-3.5 w-3.5 text-stone" strokeWidth={1.75} />
              </button>

              {cityOpen && (
                <div className="absolute right-0 top-11 w-60 rounded-[4px] border border-ivory/15 bg-charcoal/98 p-2.5 shadow-2xl backdrop-blur-md">
                  <p className="px-2 pb-1.5 font-sans text-[10px] font-medium tracking-[0.16em] text-stone uppercase">
                    Active Flagship
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setCityOpen(false);
                      router.push(cinemaHref);
                    }}
                    className="cv-focus-ring flex w-full cursor-pointer flex-col items-start rounded-[2px] bg-ivory/5 px-2.5 py-2 text-left transition-colors hover:bg-ivory/10"
                  >
                    <span className="font-sans text-sm font-medium text-ivory">
                      {selectedCity.label}
                    </span>
                    <span className="font-sans text-[11px] text-stone">
                      {selectedCity.venue} · 3D Auditorium
                    </span>
                  </button>
                </div>
              )}
            </div>

            {/* Subtle Fullscreen Toggle */}
            <button
              type="button"
              onClick={onToggleFullscreen}
              aria-label={isFullscreen ? "Exit fullscreen" : "Enter fullscreen"}
              title={isFullscreen ? "Exit fullscreen" : "Enter fullscreen"}
              className="cv-focus-ring inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-full text-ivory/80 transition-colors duration-200 hover:bg-ivory/8 hover:text-ivory"
            >
              {isFullscreen ? (
                <Minimize2 className="h-4 w-4" strokeWidth={1.75} />
              ) : (
                <Maximize2 className="h-4 w-4" strokeWidth={1.75} />
              )}
            </button>

            {/* Profile / Sign-in Pill Control */}
            <Link
              href={accountHref}
              className="cv-focus-ring inline-flex h-10 cursor-pointer items-center gap-2 rounded-full border border-ivory/22 bg-obsidian/35 px-4 font-sans text-[13px] font-medium text-ivory/92 backdrop-blur-sm transition-colors duration-200 hover:border-gold/55 hover:bg-obsidian/60 hover:text-ivory"
            >
              <User className="h-4 w-4 text-ivory/80" strokeWidth={1.75} />
              <span>{accountLabel}</span>
            </Link>
          </div>

          {/* Mobile Right Controls: Search + Hamburger (44px touch targets) */}
          <div className="flex items-center gap-1 lg:hidden">
            <button
              type="button"
              onClick={() => {
                setMobileOpen(false);
                setSearchOpen((prev) => !prev);
              }}
              aria-label="Search films"
              className="cv-focus-ring inline-flex h-11 w-11 cursor-pointer items-center justify-center text-ivory/90 transition-colors hover:text-ivory"
            >
              <Search className="h-[18px] w-[18px]" strokeWidth={1.75} />
            </button>
            <button
              type="button"
              onClick={() => {
                setSearchOpen(false);
                setMobileOpen((prev) => !prev);
              }}
              aria-label={mobileOpen ? "Close menu" : "Open menu"}
              aria-expanded={mobileOpen}
              className="cv-focus-ring inline-flex h-11 w-11 cursor-pointer items-center justify-center text-ivory/90 transition-colors hover:text-ivory"
            >
              {mobileOpen ? (
                <X className="h-5 w-5" strokeWidth={1.75} />
              ) : (
                <Menu className="h-5 w-5" strokeWidth={1.75} />
              )}
            </button>
          </div>
        </div>

        {/* Mobile Inline Search Bar */}
        {searchOpen && (
          <div className="border-t border-ivory/10 bg-obsidian/98 px-4 py-3 backdrop-blur-md lg:hidden">
            <div className="flex items-center gap-2.5 border-b border-ivory/15 pb-2">
              <Search className="h-4 w-4 text-stone" strokeWidth={1.75} />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search featured films..."
                autoFocus
                className="w-full bg-transparent font-sans text-sm text-ivory placeholder:text-stone/75 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setSearchOpen(false)}
                aria-label="Close search"
                className="cv-focus-ring inline-flex h-8 w-8 items-center justify-center text-stone hover:text-ivory"
              >
                <X className="h-4 w-4" strokeWidth={1.75} />
              </button>
            </div>
            <div className="mt-2 max-h-56 overflow-y-auto">
              {filteredMovies.map((movie) => {
                const movieIndex = movies.findIndex((m) => m.id === movie.id);
                return (
                  <button
                    key={movie.id}
                    type="button"
                    onClick={() => {
                      onSelectMovie(movieIndex);
                      setSearchOpen(false);
                    }}
                    className="flex min-h-[44px] w-full cursor-pointer items-center justify-between gap-3 py-2 text-left"
                  >
                    <span className="font-sans text-sm font-medium text-ivory">
                      {movie.title}
                    </span>
                    <span className="text-[10px] font-medium tracking-[0.12em] text-gold uppercase">
                      {movie.availability === "screening" ? "Playing" : "Soon"}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </header>

      {/* Mobile Full-Height Navigation Drawer */}
      {mobileOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Mobile Navigation"
          className="fixed inset-0 z-50 flex flex-col bg-obsidian/98 backdrop-blur-md lg:hidden"
          style={{
            paddingTop: "max(1rem, env(safe-area-inset-top))",
            paddingBottom: "max(1.5rem, env(safe-area-inset-bottom))",
          }}
        >
          <div className="flex h-12 items-center justify-between px-4 sm:px-7">
            <CineVerseLogo compact />
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              aria-label="Close navigation menu"
              className="cv-focus-ring inline-flex h-11 w-11 cursor-pointer items-center justify-center text-ivory"
            >
              <X className="h-5 w-5" strokeWidth={1.75} />
            </button>
          </div>

          <nav
            aria-label="Mobile Navigation Links"
            className="mt-8 flex flex-1 flex-col px-6 sm:px-8"
          >
            {[
              { label: "Movies", href: "#movies", isAnchor: true },
              { label: "Cinemas", href: cinemaHref, isAnchor: false },
              { label: "Experiences", href: cinemaHref, isAnchor: false },
              { label: "My Bookings", href: "/my-bookings", isAnchor: false },
            ].map((item) =>
              item.isAnchor ? (
                <a
                  key={item.label}
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
                  className="cv-focus-ring flex min-h-[56px] items-center border-b border-ivory/10 font-display text-3xl font-normal text-ivory transition-colors hover:text-gold"
                >
                  {item.label}
                </a>
              ) : (
                <Link
                  key={item.label}
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
                  className="cv-focus-ring flex min-h-[56px] items-center border-b border-ivory/10 font-display text-3xl font-normal text-ivory transition-colors hover:text-gold"
                >
                  {item.label}
                </Link>
              )
            )}

            <div className="mt-auto space-y-4 border-t border-ivory/10 pt-6">
              <div className="flex items-center justify-between text-sm text-stone">
                <span className="inline-flex items-center gap-2">
                  <MapPin className="h-4 w-4 text-gold" strokeWidth={1.75} />
                  <span>
                    {selectedCity.label} · {selectedCity.venue}
                  </span>
                </span>
              </div>

              <div className="flex items-center gap-3">
                <Link
                  href={accountHref}
                  onClick={() => setMobileOpen(false)}
                  className="cv-focus-ring inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-[2px] border border-ivory/20 font-sans text-xs font-medium tracking-[0.14em] text-ivory uppercase"
                >
                  <User className="h-3.5 w-3.5" strokeWidth={1.75} />
                  <span>{accountLabel}</span>
                </Link>
                <button
                  type="button"
                  onClick={() => {
                    onToggleFullscreen();
                    setMobileOpen(false);
                  }}
                  className="cv-focus-ring inline-flex min-h-[44px] items-center justify-center gap-2 rounded-[2px] border border-ivory/20 px-4 font-sans text-xs font-medium tracking-[0.14em] text-ivory/85 uppercase"
                >
                  {isFullscreen ? (
                    <Minimize2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                  ) : (
                    <Maximize2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                  )}
                  <span>{isFullscreen ? "Exit" : "Full"}</span>
                </button>
              </div>
            </div>
          </nav>
        </div>
      )}
    </>
  );
}
