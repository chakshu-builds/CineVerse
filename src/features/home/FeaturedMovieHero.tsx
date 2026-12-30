"use client";

import Image from "next/image";

import { HeroTrailer } from "@/features/home/HeroTrailer";
import { useRouteIntent } from "@/hooks/useRouteIntent";

import dynamic from "next/dynamic";

import { formatRuntime } from "@/utils/formatters";
import { useScrollBounds, useScrolledPast } from "@/hooks/useScroll";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import gsap from "gsap";
import {
  ArrowRight,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  MapPin,
  Maximize2,
  Menu,
  Minimize2,
  Search,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { CineVerseLogo } from "@/components/brand/CineVerseLogo";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import { useLocation } from "@/features/location/LocationContext";
import {
  getMovieBySlugOrId,
  type CatalogueMovie,
} from "@/features/movies/catalogue";
import {
  FEATURED_MOVIES,
  FeaturedMovie,
  SELECTED_MOVIE_STORAGE_KEY,
} from "@/features/movies/featuredMovies";

const ExploreFilmsOverlay = dynamic(() => import("@/features/movies/ExploreFilmsOverlay").then(module => module.ExploreFilmsOverlay));


function summarizeOverview(text: string | null | undefined): string {
  if (!text) return "";
  const trimmed = text.trim();
  if (trimmed.length <= 155) return trimmed;
  const firstSentence = trimmed.match(/^[^.!?]+[.!?]/);
  if (firstSentence && firstSentence[0].length <= 170) {
    return firstSentence[0].trim();
  }
  return `${trimmed.slice(0, 152).replace(/\s+\S*$/, "")}…`;
}

export interface FeaturedMovieHeroProps {
  selectionRef?: React.Ref<(movie: CatalogueMovie) => void>;
  externalMovie?: CatalogueMovie | null;
  onClearExternalMovie?: () => void;
  onSelectExternalMovie?: (movie: CatalogueMovie) => void;
}

export function FeaturedMovieHero({
  selectionRef,
  externalMovie = null,
  onClearExternalMovie,
  onSelectExternalMovie,
}: FeaturedMovieHeroProps = {}) {
  const router = useRouter();
  const prefetch = useRouteIntent();
  const [activeIndex, setActiveIndex] = useState(0);
  const [videoReady, setVideoReady] = useState(false);
  const [motionPaused, setMotionPaused] = useState(false);
  const [exploreOpen, setExploreOpen] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isMuted, setIsMuted] = useState(true);
  const navScrolled = useScrolledPast(40);
  const [heroInView, setHeroInView] = useState(true);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const { selectedCity, openLocationModal } = useLocation();
  const [ytFailedKey, setYtFailedKey] = useState<string | null>(null);
  const [ytPlayingKey, setYtPlayingKey] = useState<string | null>(null);
  const [failedTrailers, setFailedTrailers] = useState<Record<string, boolean>>({});
  const heroSectionRef = useRef<HTMLElement | null>(null);
  const ytContainerRef = useRef<HTMLDivElement | null>(null);
  const ytPlayerRef = useRef<{
    destroy?: () => void;
    playVideo?: () => void;
    pauseVideo?: () => void;
    unMute?: () => void;
    mute?: () => void;
    setVolume?: (v: number) => void;
  } | null>(null);
  const hasUserInteractedRef = useRef(false);
  const activeMovieIdRef = useRef<string>(FEATURED_MOVIES[0].id);
  const isMutedRef = useRef(isMuted);
  useEffect(() => { isMutedRef.current = isMuted; }, [isMuted]);
  const playbackAllowed = useRef(true);
  const heroVideoRef = useRef<HTMLVideoElement | null>(null);
  const copyRef = useRef<HTMLDivElement | null>(null);
  const carouselRef = useRef<HTMLDivElement | null>(null);

  const reducedMotion = useReducedMotion();

  // Resolve whether active movie is one of the 3 local featured movies or an external catalogue film
  const externalFeaturedIdx = featuredIndex(externalMovie);
  const isUsingExternalNonFeatured = Boolean(
    externalMovie && externalFeaturedIdx === -1
  );

  const activeMovie: FeaturedMovie = FEATURED_MOVIES[activeIndex];
  const todayIso = new Date().toISOString().slice(0, 10);

  const activeTitle = isUsingExternalNonFeatured && externalMovie
    ? externalMovie.title
    : activeMovie.title;
  const activeLogo = isUsingExternalNonFeatured && externalMovie
    ? externalMovie.logo
    : activeMovie.titleLogo ?? null;
  const activeBackdrop = isUsingExternalNonFeatured && externalMovie
    ? externalMovie.backdrop ?? externalMovie.poster ?? activeMovie.backdropSrc
    : activeMovie.backdropSrc;
  const activeStatusLabel = isUsingExternalNonFeatured && externalMovie
    ? externalMovie.bookable
      ? "NOW SHOWING"
      : externalMovie.releaseDate && externalMovie.releaseDate > todayIso
        ? "COMING SOON"
        : "FEATURED"
    : activeMovie.availability === "screening"
      ? "NOW SHOWING"
      : "COMING SOON";
  const activeCatalogueEntry = isUsingExternalNonFeatured && externalMovie
    ? externalMovie
    : getMovieBySlugOrId(activeMovie.id);
  const activeYoutubeKey = activeCatalogueEntry?.trailer?.videoKey ?? null;
  const activeBookingId = isUsingExternalNonFeatured && externalMovie
    ? externalMovie.localId ?? externalMovie.slug
    : activeMovie.id;
  // Featured films use the configured MP4 and keep their backdrop if playback fails.
  const localTrailerFailed = Boolean(failedTrailers[activeMovie.id]);
  const useFeaturedTrailer = Boolean(
    !isUsingExternalNonFeatured && !localTrailerFailed
  );
  const useYouTubeForActive = Boolean(
    isUsingExternalNonFeatured &&
      activeYoutubeKey &&
      ytFailedKey !== activeYoutubeKey
  );


  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener("fullscreenchange", onFsChange);
    return () => document.removeEventListener("fullscreenchange", onFsChange);
  }, []);

  const handleToggleFullscreen = useCallback(async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // Ignore fullscreen denial
    }
  }, []);

  // Persist selected movie for 3D auditorium CINEMA_SCREEN integration
  useEffect(() => {
    try {
      sessionStorage.setItem(
        SELECTED_MOVIE_STORAGE_KEY,
        JSON.stringify({
          id: activeMovie.id,
          title: activeMovie.title,
          backdropSrc: activeMovie.backdropSrc,
          hlsStreamSrc: activeMovie.trailerPath,
        })
      );
    } catch {
      // Ignore storage errors
    }
  }, [activeMovie]);

  // Subtle hero entrance animation on mount (respects prefers-reduced-motion)
  useEffect(() => {
    if (reducedMotion || !copyRef.current) return;
    const nodes = Array.from(copyRef.current.children);
    gsap.fromTo(
      nodes,
      { opacity: 0, y: 15 },
      {
        opacity: 1,
        y: 0,
        duration: 0.6,
        stagger: 0.08,
        ease: "power3.out",
        clearProps: "transform,opacity",
      }
    );
  }, [reducedMotion]);

  const { canPrev: canScrollPrev, canNext: canScrollNext, update: updateCarouselOverflow } = useScrollBounds(carouselRef);

  useEffect(() => {
    activeMovieIdRef.current = activeBookingId;
  }, [activeBookingId]);

  // Unlock trailer audio immediately on first user gesture (local + YouTube)
  useEffect(() => {
    const unlockAudio = () => {
      hasUserInteractedRef.current = true;
      const activeVid = heroVideoRef.current;
      if (useFeaturedTrailer && activeVid) {
        activeVid.volume = 0.75;
        if (activeVid.muted) {
          activeVid.muted = false;
          setIsMuted(false);
        }
      }
      if (useYouTubeForActive && ytPlayerRef.current) {
        try {
          ytPlayerRef.current.unMute?.();
          ytPlayerRef.current.setVolume?.(75);
        } catch {
          // Ignore YouTube API errors before ready
        }
      }
    };
    window.addEventListener("pointerdown", unlockAudio, { once: true });
    window.addEventListener("keydown", unlockAudio, { once: true });
    return () => {
      window.removeEventListener("pointerdown", unlockAudio);
      window.removeEventListener("keydown", unlockAudio);
    };
  }, [useFeaturedTrailer, useYouTubeForActive]);

  useEffect(() => {
    const video = heroVideoRef.current;
    let modalOpen = false;
    let current = true;
    const syncPlayback = () => {
      const paused = document.hidden || motionPaused || !heroInView || modalOpen;
      playbackAllowed.current = !paused;
      if (paused) {
        video?.pause();
        ytPlayerRef.current?.pauseVideo?.();
      } else {
        ytPlayerRef.current?.playVideo?.();
        void video?.play().catch(() => {
          if (current && video && !video.muted) {
            video.muted = true;
            void video.play().catch(() => {});
          }
        });
      }
    };
    const onModal = (event: Event) => {
      modalOpen = Boolean((event as CustomEvent<{ open?: boolean }>).detail?.open);
      syncPlayback();
    };
    syncPlayback();
    document.addEventListener("visibilitychange", syncPlayback);
    window.addEventListener("cineverse:trailer-modal", onModal);
    return () => {
      current = false;
      document.removeEventListener("visibilitychange", syncPlayback);
      window.removeEventListener("cineverse:trailer-modal", onModal);
    };
  }, [activeBookingId, heroInView, motionPaused, reducedMotion]);

  const animateHeroCopy = useCallback(() => {
    if (reducedMotion || !copyRef.current) return;
    const nodes = Array.from(copyRef.current.children);
    gsap.killTweensOf(nodes);
    gsap.fromTo(
      nodes,
      { opacity: 0, y: 12 },
      {
        opacity: 1,
        y: 0,
        duration: 0.52,
        stagger: 0.06,
        ease: "power3.out",
        clearProps: "transform,opacity",
      }
    );
  }, [reducedMotion]);

  const handleSelectMovie = useCallback((index: number) => {
    if (index === activeIndex || !FEATURED_MOVIES[index]) return;
    setExploreOpen(false);
    setVideoReady(false);
    setActiveIndex(index);
    animateHeroCopy();
  }, [activeIndex, animateHeroCopy]);

  const handleStepMovie = (delta: -1 | 1) => {
    const next = (activeIndex + delta + FEATURED_MOVIES.length) % FEATURED_MOVIES.length;
    handleSelectMovie(next);
  };

  // Observe hero visibility to pause playback when scrolled far past hero
  useEffect(() => {
    const el = heroSectionRef.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      ([entry]) => setHeroInView(Boolean(entry?.isIntersecting)),
      { threshold: 0.1 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  React.useImperativeHandle(selectionRef, () => (movie: CatalogueMovie) => {
    const index = featuredIndex(movie);
    if (index >= 0) handleSelectMovie(index);
    else setVideoReady(false);
  }, [handleSelectMovie]);

  const externalSlug = isUsingExternalNonFeatured ? externalMovie?.slug : null;
  useEffect(() => {
    if (externalSlug) animateHeroCopy();
  }, [externalSlug, animateHeroCopy]);

  const bookingHref = "/movies/" + encodeURIComponent(activeCatalogueEntry?.slug ?? activeBookingId) + "/showtimes";

  const showFallbackBackdrop =
    !useFeaturedTrailer || !videoReady || reducedMotion;
  const focalPosition = isUsingExternalNonFeatured
    ? "center center"
    : activeMovie.focalPosition ?? "center center";
  const displaySynopsis =
    isUsingExternalNonFeatured && externalMovie
      ? summarizeOverview(externalMovie.overview)
      : activeMovie.shortSynopsis ?? activeMovie.description;

  const metadataParts = (
    isUsingExternalNonFeatured && externalMovie
      ? [
          externalMovie.certification,
          formatRuntime(externalMovie.runtime),
          externalMovie.genres.slice(0, 2).join(", "),
          externalMovie.languages[0],
        ]
      : [activeMovie.genre, activeMovie.subtitle]
  ).filter((part): part is string => Boolean(part));

  const showLocalTrailer = useFeaturedTrailer && !reducedMotion;
  const shouldRenderHeroYouTube = Boolean(
    useYouTubeForActive &&
      activeYoutubeKey &&
      !reducedMotion &&
      !motionPaused
  );

  // Official YouTube IFrame Player API for single active hero trailer (destroys on movie switch/unmount)
  useEffect(() => {
    if (!shouldRenderHeroYouTube || !activeYoutubeKey || !ytContainerRef.current) {
      ytPlayerRef.current?.destroy?.();
      ytPlayerRef.current = null;
      return;
    }

    let cancelled = false;
    const ownedMovieId = activeBookingId;
    const container = ytContainerRef.current;
    container.innerHTML = "";
    const mountEl = document.createElement("div");
    mountEl.style.position = "absolute";
    mountEl.style.inset = "0";
    mountEl.style.width = "100%";
    mountEl.style.height = "100%";
    container.appendChild(mountEl);

    type YTApi = {
      Player: new (
        el: HTMLElement,
        opts: Record<string, unknown>
      ) => {
        destroy?: () => void;
        playVideo?: () => void;
        pauseVideo?: () => void;
        unMute?: () => void;
        mute?: () => void;
        setVolume?: (v: number) => void;
      };
    };
    const win = window as unknown as {
      YT?: YTApi;
      onYouTubeIframeAPIReady?: () => void;
    };

    const createPlayer = () => {
      if (cancelled || activeMovieIdRef.current !== ownedMovieId || !win.YT?.Player) return;
      ytPlayerRef.current?.destroy?.();
      ytPlayerRef.current = new win.YT.Player(mountEl, {
        videoId: activeYoutubeKey,
        host: "https://www.youtube-nocookie.com",
        width: "100%",
        height: "100%",
        playerVars: {
          autoplay: 1,
          controls: 0,
          playsinline: 1,
          rel: 0,
          enablejsapi: 1,
          iv_load_policy: 3,
          mute: 1,
          cc_load_policy: 0,
          origin: window.location.origin,
        },
        events: {
          onReady: (event: { target?: { setVolume?: (v: number) => void; unMute?: () => void; playVideo?: () => void; mute?: () => void } }) => {
            if (cancelled || activeMovieIdRef.current !== ownedMovieId) {
              return;
            }
            const p = event?.target;
            if (!p) return;
            try {
              p.setVolume?.(75);
              if (hasUserInteractedRef.current && !isMutedRef.current) {
                p.unMute?.();
              } else {
                p.mute?.();
              }
              if (playbackAllowed.current && !document.hidden) p.playVideo?.();
            } catch {
              // Ignore API errors
            }
          },
          onStateChange: (event: { data?: number }) => {
            if (cancelled || activeMovieIdRef.current !== ownedMovieId) return;
            if (event?.data === 1) {
              setYtPlayingKey(activeYoutubeKey);
            }
          },
          onError: () => {
            if (cancelled || activeMovieIdRef.current !== ownedMovieId) return;
            setYtPlayingKey(null);
            setYtFailedKey(activeYoutubeKey);
          },
        },
      });
    };

    if (win.YT?.Player) {
      createPlayer();
    } else {
      const prevReady = win.onYouTubeIframeAPIReady;
      win.onYouTubeIframeAPIReady = () => {
        prevReady?.();
        createPlayer();
      };
      if (!document.querySelector('script[src="https://www.youtube.com/iframe_api"]')) {
        const tag = document.createElement("script");
        tag.src = "https://www.youtube.com/iframe_api";
        tag.async = true;
        document.head.appendChild(tag);
      }
    }

    return () => {
      cancelled = true;
      ytPlayerRef.current?.destroy?.();
      ytPlayerRef.current = null;
      container.innerHTML = "";
    };
  }, [shouldRenderHeroYouTube, activeYoutubeKey, activeBookingId]);

  return (
    <section
      ref={heroSectionRef}
      id="top"
      className="home-viewport relative isolate grid min-h-[100dvh] w-full max-w-full grid-cols-[minmax(0,1fr)] grid-rows-[auto_minmax(0,1fr)_auto] overflow-x-clip bg-[#080808] text-[#F4EEE4] lg:h-[100dvh] lg:min-h-0"
    >
      {/* Discreet keyboard/screen-reader control to pause background motion */}
      <button
        type="button"
        onClick={() => setMotionPaused((p) => !p)}
        className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-50 focus:rounded-[5px] focus:bg-[#650E24] focus:px-4 focus:py-2 focus:text-xs focus:font-medium focus:text-[#F4EEE4]"
      >
        {motionPaused ? "Resume background motion" : "Pause background motion"}
      </button>

      {/* Transparent Navigation Bar (64px mobile / 80px desktop, completely transparent at scrollY = 0) */}
      <header
        className={`fixed inset-x-0 top-0 z-40 transition-colors duration-300 ${
          navScrolled
            ? "bg-[#080808]/92 lg:backdrop-blur-md"
            : "bg-transparent"
        }`}
        style={{ paddingTop: "env(safe-area-inset-top)" }}
      >
        <div className="flex h-[64px] w-full items-center justify-between px-4 sm:h-[72px] sm:px-5 lg:h-[80px] lg:px-[4%]">
          {/* LEFT: Original Logo + Thin Divider + Movies + My Bookings */}
          <div className="flex min-w-0 items-center gap-4 lg:gap-7">
            <a
              href="#top"
              className="cv-focus-ring flex shrink-0 items-center text-[#F4EEE4]"
              aria-label="CineVerse Home"
            >
              <span className="hidden sm:inline-flex">
                <CineVerseLogo />
              </span>
              <span className="inline-flex sm:hidden">
                <CineVerseLogo compact />
              </span>
            </a>

            <span
              aria-hidden="true"
              className="hidden h-6 w-px bg-[#F4EEE4]/30 md:block"
            />

            <nav
              aria-label="Primary Navigation"
              className="hidden items-center gap-7 font-sans text-[17px] font-medium text-[#F4EEE4]/95 md:flex lg:gap-8 lg:text-[18px]"
            >
              <a
                href="#catalogue-movies"
                className="cv-focus-ring whitespace-nowrap transition-colors duration-200 hover:text-white"
              >
                Movies
              </a>
            </nav>
          </div>

          {/* RIGHT: Search + Location + Fullscreen (desktop) / Compact Menu (mobile) */}
          <div className="flex shrink-0 items-center gap-1 font-sans text-[15px] font-medium text-[#F4EEE4]/95 sm:gap-4 lg:gap-6 lg:text-[17px]">
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                setExploreOpen(true);
              }}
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

            <button
              type="button"
              onClick={handleToggleFullscreen}
              aria-label={isFullscreen ? "Exit fullscreen" : "Enter fullscreen"}
              className="cv-focus-ring hidden h-[44px] w-[44px] cursor-pointer items-center justify-center text-[#F4EEE4]/95 transition-colors duration-200 hover:text-white md:inline-flex"
            >
              {isFullscreen ? (
                <Minimize2 className="h-[22px] w-[22px]" strokeWidth={1.75} />
              ) : (
                <Maximize2 className="h-[22px] w-[22px]" strokeWidth={1.75} />
              )}
            </button>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((p) => !p)}
              aria-label={mobileMenuOpen ? "Close menu" : "Open menu"}
              aria-expanded={mobileMenuOpen}
              className="cv-focus-ring inline-flex h-[44px] w-[44px] cursor-pointer items-center justify-center text-[#F4EEE4]/95 transition-colors duration-200 hover:text-white md:hidden"
            >
              {mobileMenuOpen ? (
                <X className="h-[22px] w-[22px]" strokeWidth={1.75} />
              ) : (
                <Menu className="h-[22px] w-[22px]" strokeWidth={1.75} />
              )}
            </button>
          </div>
        </div>

        {/* Compact Mobile Dropdown Menu */}
        {mobileMenuOpen && (
          <div className="border-t border-[#C6A36B]/20 bg-[#080808]/96 px-5 py-3 md:hidden">
            <nav className="flex flex-col">
              <a
                href="#catalogue-movies"
                onClick={() => setMobileMenuOpen(false)}
                className="flex min-h-[44px] items-center border-b border-[#F4EEE4]/10 font-sans text-[15px] font-medium text-[#F4EEE4]"
              >
                Movies
              </a>
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  handleToggleFullscreen();
                }}
                className="flex min-h-[44px] cursor-pointer items-center justify-between font-sans text-[15px] font-medium text-[#F4EEE4]/90"
              >
                <span>{isFullscreen ? "Exit Fullscreen" : "Fullscreen"}</span>
                {isFullscreen ? (
                  <Minimize2 className="h-4 w-4" strokeWidth={1.75} />
                ) : (
                  <Maximize2 className="h-4 w-4" strokeWidth={1.75} />
                )}
              </button>
            </nav>
          </div>
        )}
      </header>

      {/* Row 1: Transparent overlay spacer matching fixed navbar height (zero visual strip) */}
      <div
        aria-hidden="true"
        className="pointer-events-none h-[calc(64px+env(safe-area-inset-top))] sm:h-[calc(72px+env(safe-area-inset-top))] lg:h-[calc(80px+env(safe-area-inset-top))]"
      />

      {/* Background Media Layer (absolute inset-0; never determines hero height) */}
      <div
        className="pointer-events-none absolute inset-0 z-0 overflow-hidden bg-[#080808]"
      >
        {/* Persistent active movie backdrop beneath video layers */}
        <Image width={1920} height={1080} sizes="100vw"
          key={isUsingExternalNonFeatured && externalMovie ? externalMovie.slug : activeMovie.id}
          src={activeBackdrop}
          alt=""
          decoding="async"
          fetchPriority="high"
          className="absolute inset-0 z-0 h-full w-full object-cover transition-opacity duration-500"
          style={{
            objectPosition: focalPosition,
            opacity: showFallbackBackdrop ? 1 : 0.99,
          }}
        />

        {/* Single active YouTube IFrame API player for remaining movies */}
        {shouldRenderHeroYouTube && activeYoutubeKey ? (
          <div
            className="hero-embed-frame pointer-events-none absolute inset-0 z-[3] overflow-hidden bg-transparent transition-opacity duration-[600ms]"
            style={{ opacity: ytPlayingKey === activeYoutubeKey ? 1 : 0 }}
          >
            <div
              ref={ytContainerRef}
              className="hero-embed-player absolute left-1/2 top-1/2 h-[max(100dvh,56.25vw)] w-[max(100vw,177.78dvh)] max-h-none max-w-none -translate-x-1/2 -translate-y-1/2 scale-[1.15] [&>iframe]:h-full [&>iframe]:w-full [&>iframe]:max-h-none [&>iframe]:max-w-none"
            />
          </div>
        ) : (
          showLocalTrailer && <HeroTrailer
            key={activeMovie.id}
            videoRef={heroVideoRef}
            playbackAllowed={playbackAllowed}
            source={activeMovie.trailerPath}
            movieId={activeMovie.id}
            muted={isMuted}
            onReady={() => setVideoReady(true)}
            onError={() => setFailedTrailers(previous => ({ ...previous, [activeMovie.id]: true }))}
          />
        )}

        {/* Desktop Left Directional Gradient */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-10 hidden lg:block"
          style={{
            background:
              "linear-gradient(90deg, rgba(8,8,8,0.72) 0%, rgba(8,8,8,0.46) 20%, rgba(8,8,8,0.18) 38%, rgba(8,8,8,0.03) 60%, transparent 100%)",
          }}
        />

        {/* Bottom Seamless Transition Gradient */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-10"
          style={{
            background:
              "linear-gradient(0deg, #080808 0%, rgba(8,8,8,0.68) 12%, rgba(8,8,8,0.18) 28%, transparent 46%)",
          }}
        />
      </div>

      {/* Row 2: Movie Details (vertically centered in allocated grid area: ~15–58% desktop) */}
      <div className="hero-details relative z-20 flex min-h-0 min-w-0 w-full items-center justify-between gap-6 px-4 py-6 sm:px-5 lg:px-[4%] lg:py-4">
        <div ref={copyRef} className="min-w-0 w-full max-w-[580px]">
          {/* A. Movie Status */}
          <div className="flex items-center gap-3">
            <span className="font-sans text-[11px] font-semibold tracking-[0.28em] text-[#C6A36B] uppercase sm:text-[13px]">
              {activeStatusLabel}
            </span>
            <span
              aria-hidden="true"
              className="h-px w-9 bg-[#C6A36B]/85"
            />
          </div>

          {/* B. Movie Title (max-h 135px desktop / 90px mobile) */}
          {activeLogo ? (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img
              src={activeLogo}
              alt={activeTitle}
              className="mt-2 max-h-[90px] w-auto max-w-[75vw] object-contain object-left sm:max-h-[115px] lg:max-h-[135px] lg:max-w-[min(42vw,440px)] [@media(max-height:760px)]:max-h-[104px]"
            />
          ) : (
            <h1
              className="mt-2 text-[clamp(34px,9vw,48px)] leading-[1.02] font-semibold tracking-[-0.02em] text-[#F4EEE4] lg:text-[clamp(44px,3.8vw,68px)]"
              data-cv-serif=""
            >
              {activeTitle}
            </h1>
          )}

          {/* C. Metadata (15-16px desktop) */}
          <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 font-sans text-[12px] font-medium text-[#F4EEE4]/92 sm:mt-2.5 sm:gap-x-2.5 sm:text-[15px] lg:text-[16px]">
            {metadataParts.map((part, idx) => (
              <React.Fragment key={part}>
                {idx > 0 && (
                  <span aria-hidden="true" className="text-[#F4EEE4]/55">
                    •
                  </span>
                )}
                <span>{part}</span>
              </React.Fragment>
            ))}
          </div>

          {/* D. Concise synopsis (16-17px desktop) */}
          <p className="mt-2 line-clamp-2 min-w-0 w-full max-w-[520px] break-words font-sans text-[14px] leading-[1.5] text-[#F4EEE4]/88 sm:text-[16px] lg:text-[17px]">
            {displaySynopsis}
          </p>

          {/* Exactly Two Hero Action Buttons (50-54px desktop / 48px mobile) */}
          <div className="mt-4 flex min-w-0 w-full flex-wrap items-center gap-[10px] sm:gap-4 [@media(max-height:760px)]:mt-3">
            <button
              type="button"
              onPointerEnter={() => prefetch(bookingHref)}
              onFocus={() => prefetch(bookingHref)}
              onClick={() => router.push(bookingHref)}
              className="group cv-focus-ring inline-flex h-[48px] min-w-[140px] flex-1 cursor-pointer items-center justify-center gap-2 whitespace-nowrap rounded-[6px] bg-[#650E24] px-4 font-sans text-[14px] font-semibold text-[#F4EEE4] transition-colors duration-[220ms] hover:bg-[#851332] sm:h-[52px] sm:min-w-0 sm:flex-none sm:px-[26px] sm:text-[16px]"
            >
              <span>Book Tickets</span>
              <ArrowRight
                className="h-4 w-4 shrink-0 transition-transform duration-[220ms] group-hover:translate-x-[3px]"
                strokeWidth={2}
              />
            </button>

            <button
              type="button"
              onClick={() => setExploreOpen(true)}
              className="cv-focus-ring inline-flex h-[48px] min-w-[140px] flex-1 cursor-pointer items-center justify-center whitespace-nowrap rounded-[6px] border-[1.5px] border-[#F4EEE4]/80 bg-transparent px-4 font-sans text-[14px] font-medium text-[#F4EEE4] transition-colors duration-[220ms] hover:bg-[#F4EEE4]/10 sm:h-[52px] sm:min-w-0 sm:flex-none sm:px-[26px] sm:text-[16px]"
            >
              Explore Films
            </button>
          </div>
        </div>

        {/* Minimal Circular Mute / Unmute Control (hidden) */}
        <div className="hidden shrink-0 self-end">
          <button
            type="button"
            onClick={() => {
              const nextMuted = !isMuted;
              setIsMuted(nextMuted);
              const activeVid = heroVideoRef.current;
              if (activeVid) {
                activeVid.muted = nextMuted;
                if (!nextMuted && activeVid.paused) {
                  activeVid.play().catch(() => {
                    activeVid.muted = true;
                    setIsMuted(true);
                  });
                }
              }
            }}
            aria-label={isMuted ? "Unmute trailer audio" : "Mute trailer audio"}
            className="cv-focus-ring inline-flex h-[44px] w-[44px] cursor-pointer items-center justify-center rounded-full border border-[#F4EEE4]/40 bg-[#080808]/35 text-white transition-colors duration-200 hover:border-[#F4EEE4]/80 hover:bg-[#080808]/60"
          >
            {isMuted ? (
              <VolumeX className="h-[18px] w-[18px]" strokeWidth={1.75} />
            ) : (
              <Volume2 className="h-[18px] w-[18px]" strokeWidth={1.75} />
            )}
          </button>
        </div>
      </div>

      {/* Row 3: Featured Films Carousel (kept completely inside initial desktop viewport: ~65–97%) */}
      <div
        id="movies"
        className="relative z-20 min-w-0 w-full px-4 pt-2 pb-[calc(18px+env(safe-area-inset-bottom))] sm:px-5 lg:px-[4%] lg:pt-2 lg:pb-6 [@media(max-height:760px)]:pb-4"
      >
        <div className="mb-2.5 flex items-center justify-between gap-4 [@media(max-height:760px)]:mb-2">
          <h2
            className="text-[24px] leading-tight font-semibold text-[#F4EEE4] sm:text-[28px] lg:text-[31px] [@media(max-height:760px)]:text-[26px]"
            data-cv-serif=""
          >
            Featured Films
          </h2>

          {(canScrollPrev || canScrollNext) && (
            <div className="hidden items-center gap-3 sm:flex">
              <button
                type="button"
                onClick={() => handleStepMovie(-1)}
                aria-label="Previous featured film"
                className="cv-focus-ring cursor-pointer p-1 text-[#F4EEE4]/75 transition-colors duration-200 hover:text-[#F4EEE4]"
              >
                <ChevronLeft className="h-5 w-5" strokeWidth={1.75} />
              </button>
              <button
                type="button"
                onClick={() => handleStepMovie(1)}
                aria-label="Next featured film"
                className="cv-focus-ring cursor-pointer p-1 text-[#F4EEE4]/75 transition-colors duration-200 hover:text-[#F4EEE4]"
              >
                <ChevronRight className="h-5 w-5" strokeWidth={1.75} />
              </button>
            </div>
          )}
        </div>

        <div
          ref={carouselRef}
          onScroll={updateCarouselOverflow}
          className="no-scrollbar flex snap-x snap-mandatory gap-[12px] overflow-x-auto pb-1 sm:gap-[14px]"
        >
          {FEATURED_MOVIES.map((movie, idx) => {
            const isActive = !isUsingExternalNonFeatured && idx === activeIndex;
            const catalogueEntry = getMovieBySlugOrId(movie.id);
            const thumbSrc =
              catalogueEntry?.backdrop ?? movie.thumbnail ?? movie.backdropSrc;
            const thumbLogo = catalogueEntry?.logo ?? movie.titleLogo ?? null;
            return (
              <button
                key={movie.id}
                type="button"
                onClick={() => {
                  onClearExternalMovie?.();
                  handleSelectMovie(idx);
                }}
                aria-pressed={isActive}
                className="cv-focus-ring group flex w-[43vw] max-w-[270px] shrink-0 snap-start cursor-pointer flex-col text-left sm:w-[30vw] lg:w-[clamp(210px,18vw,270px)] [@media(max-height:760px)]:lg:w-[215px]"
              >
                <div
                  className={`relative aspect-video max-h-[155px] w-full overflow-hidden rounded-[7px] border-2 bg-[#141414] transition-[opacity,border-color] duration-200 [@media(max-height:760px)]:max-h-[121px] ${
                    isActive
                      ? "border-[#C6A36B] opacity-100"
                      : "border-transparent opacity-95 group-hover:opacity-100"
                  }`}
                >
                  <Image
                    width={400}
                    height={225}
                    sizes="(max-width: 639px) 44vw, (max-width: 1023px) 30vw, 22vw"
                    src={thumbSrc}
                    decoding="async"
                    loading={idx > 2 ? "lazy" : "eager"}
                    alt={movie.title}
                    className="h-full w-full object-cover object-center"
                  />
                  {thumbLogo && (
                    <>
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-black/55 via-black/15 to-transparent"
                      />
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={thumbLogo}
                        alt=""
                        decoding="async"
                        loading="lazy"
                        className={`pointer-events-none absolute bottom-2.5 left-3 max-h-[28%] w-auto max-w-[48%] object-contain object-left-bottom ${
                          movie.id === "king"
                            ? "brightness-125 contrast-110 drop-shadow-[0_1px_8px_rgba(0,0,0,0.8)]"
                            : "drop-shadow-[0_1px_6px_rgba(0,0,0,0.55)]"
                        }`}
                      />
                    </>
                  )}
                </div>
                <p
                  className="mt-1.5 truncate text-left text-[15px] leading-snug font-medium text-[#F4EEE4] sm:mt-2 sm:text-[18px] lg:text-[20px] [@media(max-height:760px)]:text-[16px]"
                  data-cv-serif=""
                >
                  {movie.title}
                </p>
              </button>
            );
          })}
        </div>
      </div>

      {/* Shared Explore Films / Search Experience */}
      {exploreOpen && (
        <ExploreFilmsOverlay
          open={exploreOpen}
          movies={FEATURED_MOVIES}
          activeMovieId={activeBookingId}
          onSelectMovie={(idx) => {
            onClearExternalMovie?.();
            handleSelectMovie(idx);
          }}
          onSelectCatalogueMovie={(movie) => {
            setExploreOpen(false);
            onSelectExternalMovie?.(movie);
          }}
          onClose={() => setExploreOpen(false)}
        />
      )}
    </section>
  );
}

function featuredIndex(movie: CatalogueMovie | null) {
  return movie?.localId ? FEATURED_MOVIES.findIndex(item => item.id === movie.localId) : -1;
}
