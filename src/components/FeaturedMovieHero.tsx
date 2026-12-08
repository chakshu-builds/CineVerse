"use client";

import React, {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import Hls from "hls.js";
import gsap from "gsap";
import { useRouter } from "next/navigation";
import {
  FEATURED_MOVIES,
  FeaturedMovie,
  SELECTED_MOVIE_STORAGE_KEY,
} from "@/data/featuredMovies";
import { ScreeningSelectionModal } from "@/components/theatre/ScreeningSelectionModal";

function destroyHlsInstance(instance: Hls | null) {
  if (!instance) return;
  try {
    instance.stopLoad();
    instance.detachMedia();
    instance.destroy();
  } catch {
    // Ignore teardown errors on already-destroyed instances
  }
}

function subscribeReducedMotion(cb: () => void) {
  const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
}

function getReducedMotionSnapshot() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function getReducedMotionServerSnapshot() {
  return false;
}

export function FeaturedMovieHero() {
  const router = useRouter();
  const [activeIndex, setActiveIndex] = useState(0);
  const [screeningModalMovie, setScreeningModalMovie] = useState<FeaturedMovie | null>(null);
  const [authUser, setAuthUser] = useState<{ id: string; name: string } | null>(null);
  const [watchlistMap, setWatchlistMap] = useState<Record<string, boolean>>({});
  const [activeNav, setActiveNav] = useState("Home");
  const [motionPaused, setMotionPaused] = useState(false);
  const [exploreOpen, setExploreOpen] = useState(false);
  const [autoplayFailed, setAutoplayFailed] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [isFullscreen, setIsFullscreen] = useState(false);

  useEffect(() => {
    const onFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener("fullscreenchange", onFsChange);
    return () => document.removeEventListener("fullscreenchange", onFsChange);
  }, []);

  useEffect(() => {
    let active = true;
    fetch("/api/auth/me")
      .then((r) => r.json())
      .then((d) => {
        if (!active) return;
        if (d.authenticated && d.user) {
          setAuthUser({ id: d.user.id, name: d.user.name });
          fetch("/api/watchlist")
            .then((wr) => (wr.ok ? wr.json() : null))
            .then((wd) => {
              if (!active || !wd?.items) return;
              const next: Record<string, boolean> = {};
              for (const item of wd.items as Array<{ movieId: string; notifyMe: boolean }>) {
                next[item.movieId] = item.notifyMe;
              }
              setWatchlistMap(next);
            })
            .catch(() => {});
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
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

  const reducedMotion = useSyncExternalStore(
    subscribeReducedMotion,
    getReducedMotionSnapshot,
    getReducedMotionServerSnapshot
  );

  const activeMovie: FeaturedMovie = FEATURED_MOVIES[activeIndex];

  const layerWrapRefs = useRef<[HTMLDivElement | null, HTMLDivElement | null]>([
    null,
    null,
  ]);
  const videoRefs = useRef<[HTMLVideoElement | null, HTMLVideoElement | null]>([
    null,
    null,
  ]);
  const hlsRefs = useRef<[Hls | null, Hls | null]>([null, null]);
  const activeLayerRef = useRef<0 | 1>(0);
  const transitionIdRef = useRef(0);
  const motionPausedRef = useRef(motionPaused);
  const titleMaskRef = useRef<HTMLDivElement | null>(null);
  const copyRef = useRef<HTMLDivElement | null>(null);
  const cardRefs = useRef<(HTMLButtonElement | null)[]>([]);

  useEffect(() => {
    motionPausedRef.current = motionPaused;
  }, [motionPaused]);

  // Persist selected movie for future 3D auditorium CINEMA_SCREEN integration
  useEffect(() => {
    try {
      sessionStorage.setItem(
        SELECTED_MOVIE_STORAGE_KEY,
        JSON.stringify({
          id: activeMovie.id,
          title: activeMovie.title,
          backdropSrc: activeMovie.backdropSrc,
          hlsStreamSrc: activeMovie.hlsStreamSrc,
        })
      );
    } catch {
      // Ignore storage errors
    }
  }, [activeMovie]);

  // Attach HLS (or native HLS) to a layer and resolve on first playable frame
  const attachStreamToLayer = useCallback(
    (
      layerIdx: 0 | 1,
      streamSrc: string,
      posterSrc: string,
      myTransitionId: number,
      onFirstFrameReady: () => void,
      onFatalError: () => void
    ) => {
      const video = videoRefs.current[layerIdx];
      if (!video) return;

      destroyHlsInstance(hlsRefs.current[layerIdx]);
      hlsRefs.current[layerIdx] = null;

      video.pause();
      video.muted = true;
      video.poster = posterSrc;

      let settled = false;
      const fireReadyOnce = () => {
        if (settled || myTransitionId !== transitionIdRef.current) return;
        settled = true;
        onFirstFrameReady();
      };

      const canUseHlsJs = Hls.isSupported();
      const canUseNativeHls =
        !canUseHlsJs && video.canPlayType("application/vnd.apple.mpegurl") !== "";

      if (canUseHlsJs) {
        const hls = new Hls({
          startLevel: -1,
          capLevelToPlayerSize: true,
          enableWorker: true,
          maxBufferLength: 20,
          maxMaxBufferLength: 40,
        });
        hlsRefs.current[layerIdx] = hls;

        hls.on(Hls.Events.ERROR, (_event, data) => {
          if (myTransitionId !== transitionIdRef.current) return;
          if (!data.fatal) return;
          if (data.type === Hls.ErrorTypes.NETWORK_ERROR) {
            hls.startLoad();
          } else if (data.type === Hls.ErrorTypes.MEDIA_ERROR) {
            hls.recoverMediaError();
          } else {
            destroyHlsInstance(hls);
            hlsRefs.current[layerIdx] = null;
            onFatalError();
          }
        });

        hls.loadSource(streamSrc);
        hls.attachMedia(video);

        const onLoadedData = () => {
          video.removeEventListener("loadeddata", onLoadedData);
          fireReadyOnce();
        };
        if (video.readyState >= 2) {
          fireReadyOnce();
        } else {
          video.addEventListener("loadeddata", onLoadedData, { once: true });
        }
      } else if (canUseNativeHls) {
        video.src = streamSrc;
        video.load();

        const onLoadedData = () => {
          video.removeEventListener("loadeddata", onLoadedData);
          fireReadyOnce();
        };
        const onNativeError = () => {
          video.removeEventListener("error", onNativeError);
          onFatalError();
        };
        if (video.readyState >= 2) {
          fireReadyOnce();
        } else {
          video.addEventListener("loadeddata", onLoadedData, { once: true });
          video.addEventListener("error", onNativeError, { once: true });
        }
      } else {
        onFatalError();
      }
    },
    []
  );

  // Initial mount: stream ONLY Avengers: Doomsday on layer 0 behind curtains
  useEffect(() => {
    const v0 = videoRefs.current[0];
    const v1 = videoRefs.current[1];
    const wrap0 = layerWrapRefs.current[0];
    const wrap1 = layerWrapRefs.current[1];
    if (!v0 || !v1 || !wrap0 || !wrap1) return;

    if (reducedMotion) {
      v0.pause();
      return;
    }

    const myTransitionId = ++transitionIdRef.current;
    const initialMovie = FEATURED_MOVIES[0];
    activeLayerRef.current = 0;

    gsap.set(wrap0, { opacity: 1, zIndex: 2 });
    gsap.set(wrap1, { opacity: 0, zIndex: 1 });

    attachStreamToLayer(
      0,
      initialMovie.hlsStreamSrc,
      initialMovie.backdropSrc,
      myTransitionId,
      () => {
        if (myTransitionId !== transitionIdRef.current) return;
        v0.currentTime = 0;
        v0.muted = false;
        v0.play().catch((err) => {
          if (myTransitionId !== transitionIdRef.current || err?.name === "AbortError") return;
          // Browser blocked unmuted autoplay before gesture: start muted, unmute on first interaction
          v0.muted = true;
          v0.play().catch((err2) => {
            if (myTransitionId === transitionIdRef.current && err2?.name !== "AbortError") {
              setAutoplayFailed(true);
            }
          });
        });
      },
      () => {
        if (myTransitionId === transitionIdRef.current) {
          setAutoplayFailed(true);
        }
      }
    );

    const hlsRefSnapshot = hlsRefs.current;
    const wrapsSnapshot = layerWrapRefs.current;
    const transitionRef = transitionIdRef;
    return () => {
      transitionRef.current++;
      gsap.killTweensOf(wrapsSnapshot);
      destroyHlsInstance(hlsRefSnapshot[0]);
      destroyHlsInstance(hlsRefSnapshot[1]);
      hlsRefSnapshot[0] = null;
      hlsRefSnapshot[1] = null;
      v0.pause();
      v0.removeAttribute("src");
      v0.load();
      v1.pause();
      v1.removeAttribute("src");
      v1.load();
    };
  }, [attachStreamToLayer, reducedMotion]);

  // Unmute active video on first user gesture if browser blocked initial unmuted autoplay
  useEffect(() => {
    const unlockAudio = () => {
      const activeVid = videoRefs.current[activeLayerRef.current];
      if (activeVid && activeVid.muted) {
        activeVid.muted = false;
      }
    };
    window.addEventListener("pointerdown", unlockAudio, { once: true });
    window.addEventListener("keydown", unlockAudio, { once: true });
    return () => {
      window.removeEventListener("pointerdown", unlockAudio);
      window.removeEventListener("keydown", unlockAudio);
    };
  }, []);

  // Sync accessible background motion pause/resume
  useEffect(() => {
    const activeVid = videoRefs.current[activeLayerRef.current];
    if (!activeVid || reducedMotion) return;

    if (motionPaused || document.hidden) {
      activeVid.pause();
    } else {
      activeVid.play().catch((err) => {
        if (err?.name !== "AbortError") {
          setAutoplayFailed(true);
        }
      });
    }
  }, [motionPaused, reducedMotion]);

  // Pause playback when browser tab is hidden; resume when visible
  useEffect(() => {
    const handleVisibility = () => {
      const activeVid = videoRefs.current[activeLayerRef.current];
      if (!activeVid || reducedMotion) return;
      if (document.hidden) {
        activeVid.pause();
      } else if (!motionPausedRef.current) {
        activeVid.play().catch(() => {});
      }
    };
    document.addEventListener("visibilitychange", handleVisibility);
    return () => document.removeEventListener("visibilitychange", handleVisibility);
  }, [reducedMotion]);

  // Close Explore Film panel on Escape
  useEffect(() => {
    if (!exploreOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setExploreOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [exploreOpen]);

  // Track active video time and duration via rAF for active card progress indicator
  useEffect(() => {
    let rafId = 0;
    const tick = () => {
      const activeVid = videoRefs.current[activeLayerRef.current];
      if (activeVid && Number.isFinite(activeVid.duration) && activeVid.duration > 0) {
        setDuration(activeVid.duration);
        setCurrentTime(activeVid.currentTime);
      }
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, []);

  // Smooth GSAP typography masking & staggered editorial reveal on movie switch
  const animateHeroCopy = useCallback(() => {
    if (reducedMotion) return;
    if (titleMaskRef.current) {
      gsap.killTweensOf(titleMaskRef.current);
      gsap.fromTo(
        titleMaskRef.current,
        { clipPath: "inset(0% 0% 100% 0%)", y: 12, opacity: 0 },
        {
          clipPath: "inset(0% 0% 0% 0%)",
          y: 0,
          opacity: 1,
          duration: 0.65,
          ease: "power3.out",
          clearProps: "clipPath",
        }
      );
    }
    if (copyRef.current) {
      const otherNodes = Array.from(copyRef.current.children).filter(
        (el) => el !== titleMaskRef.current
      );
      gsap.killTweensOf(otherNodes);
      gsap.fromTo(
        otherNodes,
        { opacity: 0, y: 12 },
        {
          opacity: 1,
          y: 0,
          duration: 0.55,
          stagger: 0.055,
          ease: "power3.out",
        }
      );
    }
  }, [reducedMotion]);

  // Manual movie selection: switch HLS stream cleanly, destroy outgoing HLS instance
  const handleSelectMovie = useCallback(
    (idx: number) => {
      if (idx === activeIndex) return;
      const targetMovie = FEATURED_MOVIES[idx];
      if (!targetMovie) return;

      setExploreOpen(false);
      setAutoplayFailed(false);
      setCurrentTime(0);
      setDuration(0);
      setActiveIndex(idx);
      animateHeroCopy();

      if (reducedMotion) return;

      const myTransitionId = ++transitionIdRef.current;
      const outgoingIdx = activeLayerRef.current;
      const incomingIdx: 0 | 1 = outgoingIdx === 0 ? 1 : 0;

      const outgoingVid = videoRefs.current[outgoingIdx];
      const incomingVid = videoRefs.current[incomingIdx];
      const outgoingWrap = layerWrapRefs.current[outgoingIdx];
      const incomingWrap = layerWrapRefs.current[incomingIdx];

      if (!incomingVid || !outgoingVid || !incomingWrap || !outgoingWrap) return;

      gsap.killTweensOf([outgoingWrap, incomingWrap]);

      attachStreamToLayer(
        incomingIdx,
        targetMovie.hlsStreamSrc,
        targetMovie.backdropSrc,
        myTransitionId,
        () => {
          if (myTransitionId !== transitionIdRef.current) return;

          incomingVid.currentTime = 0;

          const startCrossfade = () => {
            if (myTransitionId !== transitionIdRef.current) return;

            outgoingVid.muted = true;
            incomingVid.muted = false;
            activeLayerRef.current = incomingIdx;

            gsap.set(incomingWrap, { zIndex: 2, opacity: 0 });
            gsap.set(outgoingWrap, { zIndex: 1, opacity: 1 });

            gsap.to(incomingWrap, {
              opacity: 1,
              duration: 0.68,
              ease: "power2.inOut",
            });

            gsap.to(outgoingWrap, {
              opacity: 0,
              duration: 0.68,
              ease: "power2.inOut",
              onComplete: () => {
                if (myTransitionId !== transitionIdRef.current) return;
                outgoingVid.pause();
                destroyHlsInstance(hlsRefs.current[outgoingIdx]);
                hlsRefs.current[outgoingIdx] = null;
                outgoingVid.removeAttribute("src");
                outgoingVid.load();
                gsap.set(outgoingWrap, { zIndex: 0 });
              },
            });
          };

          if (motionPausedRef.current) {
            startCrossfade();
          } else {
            incomingVid
              .play()
              .then(startCrossfade)
              .catch((err) => {
                if (myTransitionId !== transitionIdRef.current) return;
                if (err?.name !== "AbortError") {
                  setAutoplayFailed(true);
                }
              });
          }
        },
        () => {
          if (myTransitionId === transitionIdRef.current) {
            setAutoplayFailed(true);
          }
        }
      );
    },
    [activeIndex, animateHeroCopy, attachStreamToLayer, reducedMotion]
  );

  const handleCardHover = (idx: number, entering: boolean) => {
    if (reducedMotion) return;
    const el = cardRefs.current[idx];
    if (!el) return;
    gsap.to(el, {
      y: entering ? -4 : 0,
      duration: 0.35,
      ease: "power2.out",
      overwrite: "auto",
    });
  };

  const handlePrimaryAction = () => {
    setScreeningModalMovie(activeMovie);
  };

  const showFallbackOnly = reducedMotion || autoplayFailed;
  const progressPercent =
    duration > 0 ? Math.min(100, Math.max(0, (currentTime / duration) * 100)) : 0;

  return (
    <main className="relative flex min-h-screen w-full flex-col justify-between overflow-hidden bg-[#0D090B] text-[#F7F3EE]">
      {/* Discreet keyboard/screen-reader accessible control to pause background motion */}
      <button
        type="button"
        onClick={() => setMotionPaused((p) => !p)}
        className="sr-only focus:not-sr-only focus:fixed focus:top-4 focus:left-4 focus:z-50 focus:rounded-[4px] focus:bg-[#72132F] focus:px-4 focus:py-2 focus:text-xs focus:font-medium focus:text-[#F7F3EE]"
      >
        {motionPaused ? "Resume background motion" : "Pause background motion"}
      </button>

      {/* Continuous Edge-to-Edge Dual-Video Adaptive HLS Stage */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden bg-[#0D090B]">
        {showFallbackOnly && (
          /* eslint-disable-next-line @next/next/no-img-element */
          <img
            src={activeMovie.backdropSrc}
            alt={activeMovie.title}
            className="absolute inset-0 z-10 h-full w-full object-cover object-center"
          />
        )}

        {/* Dual Video Layer A */}
        <div
          ref={(el) => {
            layerWrapRefs.current[0] = el;
          }}
          className="absolute inset-0 will-change-[opacity]"
          style={{ opacity: showFallbackOnly ? 0 : 1 }}
        >
          <video
            ref={(el) => {
              videoRefs.current[0] = el;
            }}
            muted
            loop
            playsInline
            aria-hidden="true"
            className="h-full w-full scale-[1.36] object-cover object-center"
          />
        </div>

        {/* Dual Video Layer B */}
        <div
          ref={(el) => {
            layerWrapRefs.current[1] = el;
          }}
          className="absolute inset-0 will-change-[opacity]"
          style={{ opacity: 0 }}
        >
          <video
            ref={(el) => {
              videoRefs.current[1] = el;
            }}
            muted
            loop
            playsInline
            aria-hidden="true"
            className="h-full w-full scale-[1.36] object-cover object-center"
          />
        </div>

        {/* Seamless Radial & Bottom Feathering (Zero rectangular scrim edges behind heading) */}
        <div
          aria-hidden="true"
          className="absolute inset-0 z-10"
          style={{
            background:
              "radial-gradient(ellipse 60% 72% at 18% 56%, rgba(13,9,11,0.52) 0%, rgba(13,9,11,0.18) 54%, rgba(13,9,11,0) 100%)",
          }}
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 z-10"
          style={{
            background:
              "linear-gradient(0deg, rgba(13,9,11,0.88) 0%, rgba(13,9,11,0.42) 20%, rgba(13,9,11,0) 42%)",
          }}
        />
      </div>

      {/* Minimal Editorial Navigation */}
      <header className="relative z-30 flex items-center justify-between px-4 pt-6 sm:px-7 sm:pt-7 lg:px-9">
        <a
          href="#top"
          onClick={(e) => e.preventDefault()}
          className="flex items-center gap-3 text-[#F7F3EE] focus:outline-none"
        >
          <svg width="34" height="25" viewBox="0 0 36 26" fill="none" aria-hidden="true">
            <ellipse
              cx="14"
              cy="13"
              rx="10"
              ry="5.5"
              transform="rotate(-20 14 13)"
              stroke="#A62D4D"
              strokeWidth="1.6"
            />
            <ellipse
              cx="18"
              cy="13"
              rx="10.5"
              ry="5.5"
              transform="rotate(8 18 13)"
              stroke="#F7F3EE"
              strokeOpacity="0.9"
              strokeWidth="1.3"
            />
            <ellipse
              cx="22"
              cy="13"
              rx="9.5"
              ry="5"
              transform="rotate(32 22 13)"
              stroke="#C9B9BE"
              strokeOpacity="0.75"
              strokeWidth="1.2"
            />
          </svg>
          <span
            className="text-lg font-semibold tracking-[0.24em] text-[#F7F3EE] uppercase sm:text-xl"
            style={{ fontFamily: "var(--font-display)" }}
          >
            CINEVERSE
          </span>
        </a>

        <nav aria-label="Primary Navigation" className="hidden items-center gap-10 md:flex">
          {["Home", "Movies", "Experiences"].map((item) => {
            const isCurrent = activeNav === item;
            return (
              <a
                key={item}
                href={`#${item.toLowerCase()}`}
                onClick={(e) => {
                  e.preventDefault();
                  setActiveNav(item);
                }}
                className={`relative pb-1.5 text-[13px] font-medium tracking-[0.14em] uppercase transition-colors duration-200 ${
                  isCurrent
                    ? "text-[#F7F3EE]"
                    : "text-[#C9B9BE]/85 hover:text-[#F7F3EE]"
                }`}
              >
                {item}
                <span
                  aria-hidden="true"
                  className={`absolute inset-x-0 bottom-0 h-[2px] origin-left bg-[#A62D4D] transition-transform duration-300 ${
                    isCurrent ? "scale-x-100" : "scale-x-0"
                  }`}
                />
              </a>
            );
          })}
        </nav>

        <div className="flex items-center gap-6 text-[13px] font-medium tracking-[0.12em] text-[#F7F3EE]/90 uppercase">
          <button
            type="button"
            onClick={handleToggleFullscreen}
            aria-label={isFullscreen ? "Exit fullscreen" : "Enter fullscreen"}
            className="flex cursor-pointer items-center gap-1.5 py-1 transition-colors hover:text-[#C9B9BE] focus:outline-none"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75">
              {isFullscreen ? (
                <path d="M8 3v3a2 2 0 0 1-2 2H3m18 0h-3a2 2 0 0 1-2-2V3m0 18v-3a2 2 0 0 1 2-2h3M3 16h3a2 2 0 0 1 2 2v3" />
              ) : (
                <path d="M8 3H5a2 2 0 0 0-2 2v3m18 0V5a2 2 0 0 0-2-2h-3m0 18h3a2 2 0 0 0 2-2v-3M3 16v3a2 2 0 0 0 2 2h3" />
              )}
            </svg>
            <span className="hidden sm:inline">{isFullscreen ? "Exit" : "Fullscreen"}</span>
          </button>
          <button
            type="button"
            onClick={(e) => e.preventDefault()}
            aria-label="Search"
            className="flex cursor-pointer items-center gap-1.5 py-1 transition-colors hover:text-[#C9B9BE] focus:outline-none"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75">
              <circle cx="11" cy="11" r="7" />
              <path d="m20 20-3.5-3.5" />
            </svg>
            <span className="hidden sm:inline">Search</span>
          </button>
          <button
            type="button"
            onClick={() => router.push(authUser ? "/dashboard" : "/login")}
            aria-label="Profile"
            className="flex cursor-pointer items-center gap-1.5 py-1 transition-colors hover:text-[#C9B9BE] focus:outline-none"
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75">
              <circle cx="12" cy="8" r="4" />
              <path d="M4 20c1.8-3.8 5-5.5 8-5.5s6.2 1.7 8 5.5" />
            </svg>
            <span className="hidden sm:inline">
              {authUser ? authUser.name.split(" ")[0] : "Profile"}
            </span>
          </button>
        </div>
      </header>

      {/* Editorial Hero Composition */}
      <section className="relative z-20 mt-auto px-4 pt-8 pb-6 sm:px-7 sm:pb-8 lg:px-9 lg:pb-10">
        <div ref={copyRef} className="max-w-[920px]">
          <div ref={titleMaskRef} className="max-w-[900px] overflow-hidden">
            <h1
              className="text-5xl font-semibold text-[#F7F3EE] uppercase drop-shadow-[0_6px_28px_rgba(13,9,11,0.7)] sm:text-7xl lg:text-[6.25rem]"
              style={{
                fontFamily: "var(--font-display)",
                letterSpacing: activeMovie.titleTracking,
                lineHeight: 0.9,
              }}
            >
              {activeMovie.title}
            </h1>
          </div>

          <p
            className="mt-3 text-lg italic tracking-[0.04em] text-[#E8D5DC] sm:text-xl"
            style={{ fontFamily: "var(--font-display)" }}
          >
            {activeMovie.tagline}
          </p>

          <div className="mt-3 flex flex-wrap items-center gap-2.5 text-[11px] font-semibold tracking-[0.12em] text-[#C9B9BE] uppercase">
            <span
              className={`rounded-[2px] px-2.5 py-0.5 text-[#F7F3EE] ${
                activeMovie.availability === "upcoming"
                  ? "bg-[#350B1B] text-[#E8C5D0]"
                  : "bg-[#72132F] text-[#F7F3EE]"
              }`}
            >
              {activeMovie.availability === "upcoming" ? "Coming Soon" : "Now Screening"}
            </span>
            <span aria-hidden="true">·</span>
            <span className="text-[#F7F3EE]/90">{activeMovie.genre}</span>
            <span aria-hidden="true">·</span>
            <span>{activeMovie.subtitle}</span>
          </div>

          <p className="mt-3.5 max-w-[540px] text-sm leading-[1.65] text-[#F7F3EE]/88 sm:text-[15px]">
            {activeMovie.description}
          </p>

          <div className="mt-7 flex flex-wrap items-center gap-3.5">
            <button
              type="button"
              onClick={handlePrimaryAction}
              className="group inline-flex cursor-pointer items-center gap-2.5 rounded-lg bg-[#72132F] px-7 py-3.5 text-xs font-semibold tracking-[0.14em] text-[#F7F3EE] uppercase shadow-[inset_0_1px_0_rgba(247,243,238,0.18),0_12px_28px_-8px_rgba(114,19,47,0.75)] transition-all duration-200 hover:-translate-y-0.5 hover:bg-[#8C193B] focus:outline-none focus-visible:ring-1 focus-visible:ring-[#F7F3EE]"
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9">
                <path d="M2 9a3 3 0 0 1 0 6v2a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-2a3 3 0 0 1 0-6V7a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2Z" />
                <path d="M13 5v2" />
                <path d="M13 17v2" />
                <path d="M13 11v2" />
              </svg>
              <span>Book Tickets</span>
            </button>

            <button
              type="button"
              onClick={() => setExploreOpen(true)}
              className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-[#F7F3EE]/35 bg-[#0D090B]/35 px-6 py-3.5 text-xs font-semibold tracking-[0.14em] text-[#F7F3EE] uppercase backdrop-blur-md transition-all duration-200 hover:-translate-y-0.5 hover:border-[#F7F3EE] hover:bg-[#F7F3EE] hover:text-[#0D090B] focus:outline-none focus-visible:ring-1 focus-visible:ring-[#F7F3EE]"
            >
              <span>Explore Film</span>
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M5 12h14" />
                <path d="m12 5 7 7-7 7" />
              </svg>
            </button>

            <button
              type="button"
              onClick={async () => {
                if (!authUser) {
                  router.push("/login?redirect=/");
                  return;
                }
                const inWatchlist = activeMovie.id in watchlistMap;
                if (inWatchlist) {
                  const res = await fetch(
                    `/api/watchlist?movieId=${encodeURIComponent(activeMovie.id)}`,
                    { method: "DELETE" }
                  );
                  if (res.ok) {
                    setWatchlistMap((prev) => {
                      const next = { ...prev };
                      delete next[activeMovie.id];
                      return next;
                    });
                  }
                } else {
                  const res = await fetch("/api/watchlist", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ movieId: activeMovie.id, notifyMe: true }),
                  });
                  if (res.ok) {
                    setWatchlistMap((prev) => ({ ...prev, [activeMovie.id]: true }));
                  }
                }
              }}
              aria-pressed={activeMovie.id in watchlistMap}
              className={`inline-flex cursor-pointer items-center gap-2 rounded-lg border px-5 py-3.5 text-xs font-semibold tracking-[0.14em] uppercase backdrop-blur-md transition-all duration-200 hover:-translate-y-0.5 focus:outline-none focus-visible:ring-1 focus-visible:ring-[#F7F3EE] ${
                activeMovie.id in watchlistMap
                  ? "border-[#72132F] bg-[#350B1B]/80 text-[#F7F3EE]"
                  : "border-[#F7F3EE]/35 bg-[#0D090B]/35 text-[#F7F3EE] hover:border-[#F7F3EE]"
              }`}
            >
              <span>{activeMovie.id in watchlistMap ? "In Watchlist" : "Watchlist"}</span>
            </button>
          </div>
        </div>
      </section>

      {/* Bottom Featured Films Gallery + Lower-Right Compact Index */}
      <section
        aria-label="Featured Films"
        className="relative z-30 px-4 pb-4 sm:px-7 sm:pb-5 lg:px-9"
      >
        <div className="mb-3">
          <h2 className="text-[11px] font-semibold tracking-[0.18em] text-[#C9B9BE] uppercase">
            Featured Films
          </h2>
        </div>

        <div className="no-scrollbar flex gap-4 overflow-x-auto pt-1 sm:gap-5">
          {FEATURED_MOVIES.map((movie, idx) => {
            const isActive = idx === activeIndex;
            return (
              <button
                key={movie.id}
                ref={(el) => {
                  cardRefs.current[idx] = el;
                }}
                type="button"
                onClick={() => handleSelectMovie(idx)}
                onMouseEnter={() => handleCardHover(idx, true)}
                onMouseLeave={() => handleCardHover(idx, false)}
                aria-pressed={isActive}
                className={`group relative aspect-video w-[240px] shrink-0 cursor-pointer overflow-hidden rounded-[4px] text-left transition-opacity duration-300 focus:outline-none sm:w-[270px] lg:w-[290px] ${
                  isActive ? "opacity-100" : "opacity-60 hover:opacity-90"
                }`}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={movie.cardSrc ?? movie.backdropSrc}
                  alt={movie.title}
                  className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                />
                <div
                  aria-hidden="true"
                  className="absolute inset-0"
                  style={{
                    background:
                      "linear-gradient(180deg, rgba(13,9,11,0) 38%, rgba(13,9,11,0.88) 100%)",
                  }}
                />
                <div className="absolute inset-x-0 bottom-0 flex items-end justify-between p-3.5">
                  <div>
                    <p
                      className={`text-[10px] font-semibold tracking-[0.14em] uppercase ${
                        isActive ? "text-[#E295AD]" : "text-[#C9B9BE]"
                      }`}
                    >
                      {movie.availability === "upcoming" ? "Coming Soon" : "Now Screening"}
                    </p>
                    <p className="mt-0.5 text-sm font-semibold tracking-[0.04em] text-[#F7F3EE] uppercase">
                      {movie.title}
                    </p>
                  </div>
                </div>

                {isActive && (
                  <div
                    aria-hidden="true"
                    className="absolute inset-x-0 bottom-0 h-[3px] bg-[#350B1B]"
                  >
                    <div
                      className="h-full bg-[#A62D4D] transition-[width] duration-75 ease-linear"
                      style={{ width: `${Math.round(progressPercent * 10) / 10}%` }}
                    />
                  </div>
                )}
              </button>
            );
          })}
        </div>
      </section>

      {/* Explore Film Editorial Dossier Modal */}
      {exploreOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`${activeMovie.title} Overview`}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0D090B]/85 p-4 backdrop-blur-md sm:p-8"
        >
          <div className="relative w-full max-w-xl overflow-hidden rounded-[6px] border border-[#F7F3EE]/12 bg-[#0D090B] p-6 sm:p-8">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-[10px] font-semibold tracking-[0.22em] text-[#C9B9BE] uppercase">
                  {activeMovie.availability === "upcoming" ? "Coming Soon" : "Now Screening"} ·{" "}
                  {activeMovie.genre}
                </p>
                <h3
                  className="mt-2 text-3xl font-semibold text-[#F7F3EE] uppercase sm:text-4xl"
                  style={{ fontFamily: "var(--font-display)" }}
                >
                  {activeMovie.title}
                </h3>
                <p
                  className="mt-1 text-sm italic text-[#C9B9BE]"
                  style={{ fontFamily: "var(--font-display)" }}
                >
                  {activeMovie.tagline}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setExploreOpen(false)}
                className="cursor-pointer rounded-[4px] border border-[#F7F3EE]/25 px-3 py-1.5 text-[10px] font-medium tracking-[0.16em] text-[#F7F3EE] uppercase transition-colors hover:bg-[#F7F3EE] hover:text-[#0D090B]"
              >
                Close
              </button>
            </div>

            <div className="my-5 h-px w-full bg-[#350B1B]" />

            <p className="text-sm leading-relaxed text-[#F7F3EE]/90">
              {activeMovie.description}
            </p>
            <p className="mt-3 text-sm leading-relaxed text-[#C9B9BE]">
              {activeMovie.editorialNote}
            </p>

            <div className="mt-6 flex items-center justify-between border-t border-[#F7F3EE]/10 pt-5">
              <span className="text-xs tracking-[0.1em] text-[#C9B9BE] uppercase">
                {activeMovie.subtitle}
              </span>
              <button
                type="button"
                onClick={() => {
                  setExploreOpen(false);
                  handlePrimaryAction();
                }}
                className="cursor-pointer rounded-lg bg-[#72132F] px-5 py-2.5 text-xs font-semibold tracking-[0.12em] text-[#F7F3EE] uppercase transition-colors hover:bg-[#8C193B]"
              >
                Book Tickets
              </button>
            </div>
          </div>
        </div>
      )}

      <ScreeningSelectionModal
        key={screeningModalMovie?.id ?? "none"}
        movie={screeningModalMovie}
        onClose={() => setScreeningModalMovie(null)}
      />
    </main>
  );
}
