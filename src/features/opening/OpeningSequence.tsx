"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import { CineVerseLogo } from "@/components/brand/CineVerseLogo";
import { POSTER_COLUMNS } from "@/features/opening/posters";

interface OpeningSequenceProps {
  onComplete: () => void;
}

type OpeningStage = "counting" | "brand" | "curtains";

const RING_RADIUS = 86;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

const COLUMN_OFFSETS = [
  "0%", "-6%", "-2%", "-8%", "-1%", "-7%", "-3%",
  "-2%", "-5%", "-1%", "-7%", "-3%", "-6%", "-4%",
];

const PosterWall = React.memo(function PosterWall() {
  return (
    <div className="flex h-[155vmax] w-[155vmax] shrink-0 -rotate-[13.5deg] items-start justify-center gap-2.5 sm:gap-3">
      {POSTER_COLUMNS.map((col, colIdx) => {
        const moveUp = colIdx % 2 === 0;
        const durationSec = 18 + (colIdx % 4) * 2.5;
        return (
          <div
            key={colIdx}
            className={`w-[104px] shrink-0 sm:w-[132px] lg:w-[162px] ${
              colIdx >= 9 ? "hidden sm:block" : "block"
            }`}
            style={{ marginTop: COLUMN_OFFSETS[colIdx] }}
          >
            <div
              className="flex flex-col gap-2.5 sm:gap-3"
              style={{
                animation: `${
                  moveUp ? "cv-poster-scroll-up" : "cv-poster-scroll-down"
                } ${durationSec}s linear infinite`,
              }}
            >
              {[...col, ...col, ...col].map((poster, itemIdx) => (
                <div
                  key={`${colIdx}-${poster.id}-${itemIdx}`}
                  className="relative aspect-[2/3] w-full overflow-hidden rounded-[2px] bg-charcoal"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={poster.src}
                    alt=""
                    loading={colIdx >= 2 && colIdx <= 11 && itemIdx < 4 ? "eager" : "lazy"}
                    decoding="async"
                    className="h-full w-full object-cover"
                  />
                </div>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
});

export function OpeningSequence({ onComplete }: OpeningSequenceProps) {
  const [stage, setStage] = useState<OpeningStage>("counting");
  const [backdropCleared, setBackdropCleared] = useState(false);
  const isReducedMotion = useReducedMotion();

  const ringProgressRef = useRef<SVGCircleElement | null>(null);
  const digitRef = useRef<HTMLSpanElement | null>(null);
  const completedRef = useRef(false);

  const finish = useCallback(() => {
    if (completedRef.current) return;
    completedRef.current = true;
    onComplete();
  }, [onComplete]);

  // Lock page scroll while preloader is active, restore reliably on unmount
  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, []);

  // Single performance.now() requestAnimationFrame clock for zero drift & zero stutter
  useEffect(() => {
    if (isReducedMotion) {
      const reducedTimer = window.setTimeout(() => {
        finish();
      }, 2200);
      return () => {
        window.clearTimeout(reducedTimer);
      };
    }

    const startTime = performance.now();
    let rafId = 0;
    let lastDigit = "3";
    let currentStage: OpeningStage = "counting";
    let cleared = false;

    const tick = (now: number) => {
      const elapsed = now - startTime;

      if (elapsed < 3000) {
        // Derive digit (3 -> 2 -> 1) and ring progress from the exact same elapsed clock
        const beatIndex = Math.min(2, Math.floor(elapsed / 1000));
        const digit = String(3 - beatIndex);
        if (digit !== lastDigit) {
          lastDigit = digit;
          if (digitRef.current) {
            digitRef.current.textContent = digit;
          }
        }

        const beatProgress = (elapsed % 1000) / 1000;
        if (ringProgressRef.current) {
          ringProgressRef.current.style.strokeDashoffset = String(
            RING_CIRCUMFERENCE * (1 - beatProgress)
          );
        }
      } else if (elapsed < 4000) {
        if (currentStage !== "brand") {
          currentStage = "brand";
          setStage("brand");
        }
      } else if (elapsed < 5200) {
        if (currentStage !== "curtains") {
          currentStage = "curtains";
          setStage("curtains");
        }
        if (!cleared && elapsed >= 4220) {
          cleared = true;
          setBackdropCleared(true);
        }
      } else {
        finish();
        return;
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);

    return () => {
      window.cancelAnimationFrame(rafId);
    };
  }, [finish, isReducedMotion]);

  const isCounting = stage === "counting";
  const isBrand = stage === "brand";
  const isCurtains = stage === "curtains";

  // Simplified static opening for prefers-reduced-motion users
  if (isReducedMotion) {
    return (
      <div
        role="region"
        aria-label="CineVerse Opening Sequence"
        className="fixed inset-0 z-[100] m-0 flex h-[100dvh] w-screen flex-col items-center justify-center bg-obsidian px-6 text-center select-none"
      >
        <div className="scale-125 sm:scale-150">
          <CineVerseLogo />
        </div>
        <div className="my-6 h-px w-24 bg-gold" />
        <p className="font-sans text-caption font-medium tracking-[0.34em] text-gold uppercase">
          Beyond the screen
        </p>
        <button
          type="button"
          onClick={finish}
          className="cv-focus-ring fixed right-6 bottom-6 z-[110] cursor-pointer rounded-editorial border border-ivory/25 bg-obsidian/55 px-4 py-2 font-sans text-[11px] font-medium tracking-[0.2em] text-ivory uppercase transition-colors duration-fast hover:border-gold hover:text-gold sm:right-10 sm:bottom-8"
        >
          Enter
        </button>
      </div>
    );
  }

  return (
    <div
      role="region"
      aria-label="CineVerse Opening Sequence"
      className={`fixed inset-0 z-[100] m-0 h-[100dvh] w-screen overflow-hidden select-none ${
        backdropCleared ? "bg-transparent" : "bg-obsidian"
      }`}
    >
      {/* Layer 1: Memoized full-screen tilted moving movie poster montage (renders once) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-0 flex items-center justify-center overflow-hidden transition-opacity duration-500 ease-out"
        style={{ opacity: isCounting ? 1 : 0 }}
      >
        <PosterWall />
      </div>

      {/* Layer 2: Balanced dark overlay (fades to solid obsidian during brand reveal, clears behind curtains) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-10 bg-obsidian transition-opacity duration-500 ease-out"
        style={{
          opacity: backdropCleared ? 0 : isCounting ? 0.4 : 1,
        }}
      />

      {/* Layer 3: Persistent golden ring + single persistent countdown numeral (3 -> 2 -> 1) */}
      {isCounting && (
        <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center px-6">
          <div
            className="relative flex items-center justify-center"
            style={{
              width: "clamp(220px, 37vh, 380px)",
              height: "clamp(220px, 37vh, 380px)",
            }}
          >
            <svg
              viewBox="0 0 190 190"
              className="h-full w-full -rotate-90"
              aria-hidden="true"
            >
              <circle
                cx="95"
                cy="95"
                r={RING_RADIUS}
                fill="none"
                stroke="rgba(244, 238, 228, 0.16)"
                strokeWidth="0.75"
              />
              <circle
                ref={ringProgressRef}
                cx="95"
                cy="95"
                r={RING_RADIUS}
                fill="none"
                stroke="#C6A36B"
                strokeWidth="1.5"
                strokeLinecap="round"
                style={{
                  strokeDasharray: RING_CIRCUMFERENCE,
                  strokeDashoffset: RING_CIRCUMFERENCE,
                }}
              />
            </svg>

            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <span
                ref={digitRef}
                className="lining-nums tabular-nums font-medium leading-none tracking-tight text-ivory -translate-y-[0.04em]"
                style={{
                  fontFamily: "var(--font-countdown), var(--font-display), Georgia, serif",
                  fontSize: "clamp(140px, 24.5vh, 250px)",
                  opacity: 1,
                }}
              >
                3
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Layer 4: CineVerse Brand Reveal (3000 - 4000ms) */}
      {(isBrand || isCurtains) && (
        <div
          className="pointer-events-none absolute inset-0 z-20 flex flex-col items-center justify-center px-6 text-center transition-opacity duration-300 ease-out"
          style={{ opacity: isCurtains ? 0 : 1 }}
        >
          <div
            className="origin-center scale-125 sm:scale-[1.75]"
            style={{
              animation: "cv-brand-reveal 460ms cubic-bezier(0.22, 1, 0.36, 1) forwards",
            }}
          >
            <CineVerseLogo />
          </div>
          <div
            className="my-6 h-px w-24 origin-center bg-gold sm:w-28"
            style={{
              animation: "cv-rule-reveal 380ms cubic-bezier(0.22, 1, 0.36, 1) 120ms both",
            }}
          />
          <p
            className="font-sans text-caption font-medium tracking-[0.36em] text-gold uppercase sm:text-xs"
            style={{
              animation: "cv-brand-reveal 420ms cubic-bezier(0.22, 1, 0.36, 1) 180ms both",
            }}
          >
            Beyond the screen
          </p>
        </div>
      )}

      {/* Layer 5: Burgundy Velvet Theatre Curtains (4000 - 5200ms) */}
      {isCurtains && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-30 overflow-hidden"
          style={{
            animation: "cv-curtain-fade-in 220ms ease-out forwards",
          }}
        >
          <div
            className="absolute inset-y-0 left-0 w-[50.2%] overflow-hidden"
            style={{
              animation: "cv-curtain-left-open 1150ms cubic-bezier(0.65, 0, 0.35, 1) forwards",
            }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/curtains/curtain-left.webp"
              alt=""
              loading="eager"
              className="h-full w-full origin-left object-cover"
            />
          </div>
          <div
            className="absolute inset-y-0 right-0 w-[50.2%] overflow-hidden"
            style={{
              animation: "cv-curtain-right-open 1150ms cubic-bezier(0.65, 0, 0.35, 1) forwards",
            }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/curtains/curtain-right.webp"
              alt=""
              loading="eager"
              className="h-full w-full origin-right object-cover"
            />
          </div>
          <div
            className="absolute inset-x-0 top-0 h-28"
            style={{
              background: "linear-gradient(to bottom, rgba(8,8,8,0.58) 0%, transparent 100%)",
            }}
          />
        </div>
      )}

      {/* Minimal Pill Skip Intro Control */}
      <button
        type="button"
        onClick={finish}
        aria-label="Skip opening sequence"
        className={`group cv-focus-ring fixed right-[max(20px,env(safe-area-inset-right))] bottom-[max(20px,env(safe-area-inset-bottom))] z-[110] inline-flex h-12 cursor-pointer items-center gap-3.5 rounded-full border border-[#C6A36B]/35 bg-obsidian/60 pl-5 pr-2 font-sans text-[13px] font-medium tracking-normal text-ivory backdrop-blur-md transition-all duration-200 hover:border-[#C6A36B]/70 sm:right-[max(32px,env(safe-area-inset-right))] sm:bottom-[max(32px,env(safe-area-inset-bottom))] ${
          isCurtains ? "pointer-events-none opacity-0" : "opacity-100"
        }`}
      >
        <span>Skip intro</span>
        <span
          aria-hidden="true"
          className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gold text-obsidian"
        >
          <svg
            width="15"
            height="15"
            viewBox="0 0 16 16"
            fill="none"
            className="transition-transform duration-200 group-hover:translate-x-[2px]"
          >
            <path
              d="M3.5 8H12.5M12.5 8L8.5 4M12.5 8L8.5 12"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </span>
      </button>
    </div>
  );
}
