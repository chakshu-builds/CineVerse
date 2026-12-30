"use client";

import { bindNativeTrailer } from "@/lib/media/nativeTrailer";

import Image from "next/image";

import { useScrollBounds } from "@/hooks/useScroll";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { ArrowUpRight, ChevronLeft, ChevronRight } from "lucide-react";
import { AnimatePresence, motion } from "framer-motion";
import type { HomeMovieItem } from "@/features/home/homeCatalogue";

interface MovieCarouselProps {
  id?: string;
  title: string;
  items: HomeMovieItem[];
  variant?: "portrait" | "landscape";
  ranked?: boolean;
  showMetaBelow?: boolean;
  onSelectItem: (item: HomeMovieItem) => void;
  onWatchTrailer?: (item: HomeMovieItem) => void;
  onViewAll?: () => void;
  className?: string;
}


export function MovieCarousel({
  id,
  title,
  items,
  variant = "portrait",
  ranked = false,
  showMetaBelow = false,
  onSelectItem,
  onWatchTrailer,
  onViewAll,
  className = "",
}: MovieCarouselProps) {
  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [trailerActiveId, setTrailerActiveId] = useState<string | null>(null);
  const previewRef = useRef<HTMLVideoElement | null>(null);
  const hoverTimerRef = useRef<number | null>(null);

  const clearHoverTimer = useCallback(() => {
    if (hoverTimerRef.current !== null) {
      window.clearTimeout(hoverTimerRef.current);
      hoverTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => clearHoverTimer();
  }, [clearHoverTimer]);

  const releasePreview = useCallback(() => {
    const video = previewRef.current;
    if (!video) return;
    video.pause();
    video.removeAttribute("src");
    video.load();
  }, []);

  const registerPreview = useCallback((video: HTMLVideoElement | null) => {
    const path = video?.dataset.trailerPath;
    if (!video || !path) return;
    const unbind = bindNativeTrailer(video, path);
    previewRef.current = video;
    const syncVisibility = () => {
      if (document.hidden) video.pause();
      else if (video.hasAttribute("src")) void video.play().catch(() => {});
    };
    document.addEventListener("visibilitychange", syncVisibility);
    return () => {
      document.removeEventListener("visibilitychange", syncVisibility);
      unbind();
      if (previewRef.current === video) {
        previewRef.current = null;
      }
    };
  }, []);

  const handleCardMouseEnter = useCallback(
    (itemId: string) => {
      clearHoverTimer();
      releasePreview();
      setExpandedId(itemId);
      setTrailerActiveId(null);
      hoverTimerRef.current = window.setTimeout(() => {
        setTrailerActiveId(itemId);
      }, 500);
    },
    [clearHoverTimer, releasePreview]
  );

  const handleCardMouseLeave = useCallback(() => {
    clearHoverTimer();
    releasePreview();
    setTrailerActiveId(null);
    setExpandedId(null);
  }, [clearHoverTimer, releasePreview]);

  const { canPrev, canNext, update: updateScrollBounds } = useScrollBounds(scrollerRef, items.length);

  if (items.length === 0) return null;

  const scrollByAmount = (direction: -1 | 1) => {
    const el = scrollerRef.current;
    if (!el) return;
    const distance = Math.max(260, Math.round(el.clientWidth * 0.82));
    el.scrollBy({ left: direction * distance, behavior: "smooth" });
  };

  const isLandscape = variant === "landscape";

  // Responsive visible counts matching target:
  // Portrait: ~2.3 mobile, ~4 tablet, 6 desktop
  // Landscape: ~1.2 mobile, ~2.5-3 tablet, 4 desktop
  const slotWidthClasses = ranked
    ? "w-[44vw] sm:w-[24vw] lg:w-[calc((100%-100px)/6)]"
    : isLandscape
      ? "w-[82vw] sm:w-[44vw] md:w-[34vw] lg:w-[calc((100%-60px)/4)]"
      : "w-[42vw] sm:w-[23.5vw] lg:w-[calc((100%-100px)/6)]";

  return (
    <section
      id={id}
      aria-label={title}
      className={`relative py-6 sm:py-8 lg:py-9 ${className}`.trim()}
    >
      <div className="mx-auto w-full px-4 sm:px-5 lg:px-[4%]">
        {/* Section Heading + Minimal Gold View all ↗ */}
        <div className="mb-4 flex items-baseline justify-between gap-4 sm:mb-5">
          <h2
            className="text-[26px] leading-[1.1] font-normal tracking-[0.005em] text-[#F4EEE4] sm:text-[32px] lg:text-[38px]"
            data-cv-serif=""
          >
            {title}
          </h2>

          {onViewAll && (
            <button
              type="button"
              onClick={onViewAll}
              className="cv-focus-ring inline-flex shrink-0 cursor-pointer items-center gap-1 font-sans text-[13px] font-medium text-[#C6A36B] transition-colors duration-200 hover:text-[#F4EEE4] sm:text-[14px]"
            >
              <span>View all</span>
              <ArrowUpRight className="h-3.5 w-3.5" strokeWidth={1.75} />
            </button>
          )}
        </div>

        {/* Horizontal Carousel */}
        <div className="group/carousel relative">
          {canPrev && (
            <button
              type="button"
              onClick={() => scrollByAmount(-1)}
              aria-label={`Scroll ${title} left`}
              className="cv-focus-ring absolute top-1/2 left-0 z-20 hidden h-11 w-11 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full border border-[#C6A36B]/40 bg-[#080808]/80 text-[#F4EEE4] opacity-0 transition-opacity duration-200 hover:border-[#C6A36B] focus-visible:opacity-100 group-hover/carousel:opacity-100 md:flex"
            >
              <ChevronLeft className="h-5 w-5" strokeWidth={1.75} />
            </button>
          )}

          {canNext && (
            <button
              type="button"
              onClick={() => scrollByAmount(1)}
              aria-label={`Scroll ${title} right`}
              className="cv-focus-ring absolute top-1/2 right-0 z-20 hidden h-11 w-11 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full border border-[#C6A36B]/40 bg-[#080808]/80 text-[#F4EEE4] opacity-0 transition-opacity duration-200 hover:border-[#C6A36B] focus-visible:opacity-100 group-hover/carousel:opacity-100 md:flex"
            >
              <ChevronRight className="h-5 w-5" strokeWidth={1.75} />
            </button>
          )}

          <div
            ref={scrollerRef}
            onScroll={updateScrollBounds}
            className="no-scrollbar -my-2 flex snap-x snap-mandatory gap-4 overflow-x-auto py-2 sm:gap-5"
          >
            {items.map((item, idx) => {
              const imgSrc = isLandscape ? item.backdropSrc : item.posterSrc;
              const primaryGenre = item.genre.split("·")[0]?.trim() ?? item.genre;
              const subtitle =
                item.availability === "upcoming"
                  ? "Coming Soon"
                  : `${item.language} · ${primaryGenre}`;

              if (ranked) {
                return (
                  <div
                    key={`${title}-${item.id}`}
                    className={`flex shrink-0 snap-start items-center gap-3 sm:gap-3.5 ${slotWidthClasses}`}
                  >
                    <span
                      aria-hidden="true"
                      className="w-7 shrink-0 select-none text-center text-[44px] leading-none font-normal text-[#C6A36B] sm:w-8 sm:text-[56px] lg:text-[64px]"
                      data-cv-serif=""
                    >
                      {idx + 1}
                    </span>

                    <button
                      type="button"
                      onClick={() => onSelectItem(item)}
                      aria-label={`${idx + 1}. ${item.title}`}
                      className="group/card cv-focus-ring relative aspect-[2/3] min-w-0 flex-1 cursor-pointer overflow-hidden rounded-[8px] border border-[#C6A36B]/40 bg-[#141414] transition-[transform,border-color] duration-[250ms] ease-out hover:z-10 hover:scale-[1.035] hover:border-[#C6A36B]"
                    >
                      <Image width={320} height={480} sizes="(max-width: 639px) 36vw, (max-width: 1023px) 24vw, 17vw"
                        src={imgSrc}
                        alt={item.title}
                        loading="lazy"
                        decoding="async"
                        className="h-full w-full object-cover"
                      />
                    </button>
                  </div>
                );
              }

              const isExpanded = !isLandscape && expandedId === item.id;
              const isTrailerPlaying = isExpanded && trailerActiveId === item.id;
              const showBackdrop = isExpanded && Boolean(item.backdropSrc && item.backdropSrc !== imgSrc);
              const expandedWidthClasses =
                "w-[78vw] sm:w-[56vw] lg:w-[calc(((100%-100px)/6)*2.667)]";
              const isLocalMp4 =
                typeof item.trailerPath === "string" &&
                /\.mp4(\?|$)/i.test(item.trailerPath);

              return (
                <motion.div
                  layout
                  transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
                  key={`${title}-${item.id}`}
                  onPointerEnter={(event) => {
                    if (event.pointerType !== "mouse" && event.pointerType !== "pen") return;
                    if (!isLandscape) handleCardMouseEnter(item.id);
                  }}
                  onPointerLeave={() => {
                    if (!isLandscape) handleCardMouseLeave();
                  }}
                  className={`flex shrink-0 snap-start flex-col ${
                    isExpanded ? `${expandedWidthClasses} z-20` : slotWidthClasses
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => {
                      if (!isLandscape && window.matchMedia("(hover: none)").matches && !isExpanded) {
                        clearHoverTimer();
                        releasePreview();
                        setTrailerActiveId(null);
                        setExpandedId(item.id);
                        return;
                      }
                      onSelectItem(item);
                    }}
                    aria-label={item.title}
                    className={`group/card cv-focus-ring relative w-full cursor-pointer overflow-hidden rounded-[8px] border bg-[#141414] text-left transition-[border-color,box-shadow] duration-500 ${
                      isExpanded
                        ? "aspect-video border-[#C6A36B] shadow-[0_18px_42px_rgba(0,0,0,0.72)]"
                        : `${isLandscape ? "aspect-video" : "aspect-[2/3]"} border-[#C6A36B]/40 hover:border-[#C6A36B]`
                    }`}
                  >
                    {/* Portrait Poster */}
                    <Image width={320} height={480} sizes="(max-width: 639px) 44vw, (max-width: 1023px) 28vw, 17vw"
                      src={imgSrc}
                      alt={item.title}
                      loading="lazy"
                      decoding="async"
                      className={`h-full w-full object-cover object-center transition-opacity duration-500 ${
                        showBackdrop ? "opacity-0" : "opacity-100"
                      }`}
                    />

                    {/* Landscape Backdrop Crossfade */}
                    {showBackdrop && (
                      <Image width={320} height={480} sizes="(max-width: 639px) 78vw, (max-width: 1023px) 56vw, 40vw"
                        src={item.backdropSrc || imgSrc}
                        alt={item.title}
                        loading="lazy"
                        decoding="async"
                        className={`absolute inset-0 h-full w-full object-cover object-center transition-opacity duration-500 ${
                          isExpanded ? "opacity-100" : "opacity-0"
                        }`}
                      />
                    )}

                    {/* Autoplay Muted Trailer after 500ms hover */}
                    <AnimatePresence>
                      {isTrailerPlaying && isLocalMp4 && item.trailerPath && (
                        <motion.video
                          ref={registerPreview}
                          key={`card-video-${item.id}`}
                          initial={{ opacity: 0 }}
                          animate={{ opacity: 1 }}
                          exit={{ opacity: 0 }}
                          transition={{ duration: 0.35 }}
                          data-trailer-path={item.trailerPath}
                          autoPlay
                          muted
                          loop
                          playsInline
                          preload="metadata"
                          onError={() => {
                            setTrailerActiveId(current => current === item.id ? null : current);
                          }}
                          className="absolute inset-0 h-full w-full object-cover object-center"
                        />
                      )}
                    </AnimatePresence>

                    {/* Bottom Cinematic Gradient & Staggered Metadata on Expand */}
                    <AnimatePresence>
                      {isExpanded && (
                        <motion.div
                          initial={{ opacity: 0 }}
                          animate={{ opacity: 1 }}
                          exit={{ opacity: 0 }}
                          transition={{ duration: 0.35 }}
                          className="absolute inset-0 flex flex-col justify-end bg-gradient-to-t from-[#080808]/95 via-[#080808]/45 to-transparent p-3.5 sm:p-4"
                        >
                          <motion.h3
                            initial={{ opacity: 0, y: 8 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: 6 }}
                            transition={{ duration: 0.3, delay: 0.08 }}
                            className="truncate text-[18px] leading-tight font-normal text-[#F4EEE4] sm:text-[20px]"
                            data-cv-serif=""
                          >
                            {item.title}
                          </motion.h3>
                          <motion.p
                            initial={{ opacity: 0, y: 8 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: 6 }}
                            transition={{ duration: 0.3, delay: 0.14 }}
                            className="mt-1 truncate font-sans text-[12px] text-[#A39C94]"
                          >
                            {subtitle}
                          </motion.p>
                          <motion.div
                            initial={{ opacity: 0, y: 8 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: 6 }}
                            transition={{ duration: 0.3, delay: 0.2 }}
                            className="mt-2.5 flex items-center gap-2"
                          >
                            <span className="inline-flex h-8 items-center justify-center rounded-[5px] bg-[#650E24] px-3.5 font-sans text-[11px] font-medium text-[#F4EEE4] transition-colors hover:bg-[#7A132D]">
                              Book Tickets
                            </span>
                            {onWatchTrailer && (
                              <span
                                role="button"
                                tabIndex={0}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  onWatchTrailer(item);
                                }}
                                onKeyDown={(e) => {
                                  if (e.key === "Enter" || e.key === " ") {
                                    e.preventDefault();
                                    e.stopPropagation();
                                    onWatchTrailer(item);
                                  }
                                }}
                                className="inline-flex h-8 items-center justify-center rounded-[5px] border border-[#C6A36B]/70 bg-[#080808]/80 px-3 font-sans text-[11px] font-medium text-[#F4EEE4] transition-colors hover:border-[#C6A36B] hover:bg-[#141414]"
                              >
                                Watch Trailer
                              </span>
                            )}
                          </motion.div>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </button>

                  {(showMetaBelow || isLandscape) && (
                    <div className="mt-3 min-w-0">
                      <h3
                        className="truncate text-[17px] leading-snug font-normal text-[#F4EEE4] sm:text-[20px] lg:text-[21px]"
                        data-cv-serif=""
                      >
                        {item.title}
                      </h3>
                      <p className="mt-0.5 truncate font-sans text-[13px] text-[#A39C94] sm:text-[14px]">
                        {subtitle}
                      </p>
                    </div>
                  )}
                </motion.div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
