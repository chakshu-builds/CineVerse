"use client";

import React, { useEffect, useRef, useState } from "react";
import gsap from "gsap";
import { MOVIE_POSTERS, POSTER_COLUMNS } from "@/data/posters";

interface OpeningSequenceProps {
  onComplete: () => void;
}

const RING_RADIUS = 84;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;
const COLUMN_OFFSETS = [
  "0%", "-7%", "-3%", "-9%", "-2%", "-8%", "-4%",
  "-1%", "-6%", "-3%", "-8%", "-2%", "-7%", "-5%",
];

const CURTAIN_ASSETS = ["/curtains/curtain-left.webp", "/curtains/curtain-right.webp"];

export function OpeningSequence({ onComplete }: OpeningSequenceProps) {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const wallRef = useRef<HTMLDivElement | null>(null);
  const brandBackdropRef = useRef<HTMLDivElement | null>(null);
  const ringRef = useRef<SVGCircleElement | null>(null);
  const countdownWrapRef = useRef<HTMLDivElement | null>(null);
  const num3Ref = useRef<HTMLSpanElement | null>(null);
  const num2Ref = useRef<HTMLSpanElement | null>(null);
  const num1Ref = useRef<HTMLSpanElement | null>(null);
  const subWordmarkRef = useRef<HTMLDivElement | null>(null);
  const brandStageRef = useRef<HTMLDivElement | null>(null);
  const brandTitleRef = useRef<HTMLHeadingElement | null>(null);
  const brandRuleRef = useRef<HTMLDivElement | null>(null);
  const brandTaglineRef = useRef<HTMLParagraphElement | null>(null);
  const curtainStageRef = useRef<HTMLDivElement | null>(null);
  const curtainLeftWrapRef = useRef<HTMLDivElement | null>(null);
  const curtainRightWrapRef = useRef<HTMLDivElement | null>(null);
  const curtainLeftImgRef = useRef<HTMLImageElement | null>(null);
  const curtainRightImgRef = useRef<HTMLImageElement | null>(null);
  const skipBtnRef = useRef<HTMLButtonElement | null>(null);

  const tlRef = useRef<gsap.core.Timeline | null>(null);
  const [assetsReady, setAssetsReady] = useState(false);

  // Prioritize curtains + short cap so opening animation never stalls on 36 mosaic posters
  useEffect(() => {
    let cancelled = false;
    const prioritySrcs = [...CURTAIN_ASSETS, ...MOVIE_POSTERS.slice(0, 6).map((p) => p.src)];
    const preload = Promise.all(
      prioritySrcs.map(
        (src) =>
          new Promise<void>((resolve) => {
            const img = new Image();
            img.src = src;
            if (img.complete) {
              resolve();
              return;
            }
            img.onload = () => resolve();
            img.onerror = () => resolve();
          })
      )
    );
    const timeout = new Promise<void>((resolve) => setTimeout(resolve, 350));
    Promise.race([preload, timeout]).then(() => {
      if (!cancelled) setAssetsReady(true);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!assetsReady || !rootRef.current) return;

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reducedMotion) {
      onComplete();
      return;
    }

    const ctx = gsap.context(() => {
      const cols = gsap.utils.toArray<HTMLElement>(".poster-col-track");

      gsap.set(wallRef.current, { opacity: 1, scale: 1.02 });
      gsap.set(brandBackdropRef.current, { opacity: 1 });
      gsap.set(ringRef.current, {
        strokeDasharray: RING_CIRCUMFERENCE,
        strokeDashoffset: RING_CIRCUMFERENCE,
      });
      gsap.set(countdownWrapRef.current, { opacity: 0, scale: 0.92 });
      gsap.set([num3Ref.current, num2Ref.current, num1Ref.current], {
        opacity: 0,
        y: 16,
        scale: 0.92,
      });
      gsap.set(subWordmarkRef.current, { opacity: 0, y: 8 });
      gsap.set(brandStageRef.current, { opacity: 0 });
      gsap.set(brandTitleRef.current, { clipPath: "inset(0 0 100% 0)", y: 20 });
      gsap.set(brandRuleRef.current, { scaleX: 0 });
      gsap.set(brandTaglineRef.current, { opacity: 0, y: 10 });
      gsap.set(curtainStageRef.current, { opacity: 0 });
      gsap.set([curtainLeftWrapRef.current, curtainRightWrapRef.current], { xPercent: 0, skewX: 0 });
      gsap.set([curtainLeftImgRef.current, curtainRightImgRef.current], { scaleX: 1, scaleY: 1, xPercent: 0 });

      // Continuous alternating vertical column motion (even up, odd down, 3x strip)
      cols.forEach((col, idx) => {
        const isUp = idx % 2 === 0;
        gsap.fromTo(
          col,
          { yPercent: isUp ? 0 : -33.333 },
          {
            yPercent: isUp ? -33.333 : 0,
            duration: 18 + (idx % 3) * 2,
            ease: "none",
            repeat: -1,
          }
        );
      });

      const tl = gsap.timeline({
        defaults: { ease: "power3.out" },
        onComplete: () => {
          onComplete();
        },
      });
      tlRef.current = tl;

      // 0.0 – 0.7s : Gradually reveal moving poster mosaic beneath 62% black overlay
      tl.to(
        brandBackdropRef.current,
        { opacity: 0.62, duration: 0.68, ease: "power2.out" },
        0.02
      );
      tl.to(wallRef.current, { scale: 1, duration: 0.7, ease: "power2.out" }, 0.0);

      // 0.7 – 2.5s : Bright White Bold Countdown + Champagne Gold Ring
      tl.to(
        countdownWrapRef.current,
        { opacity: 1, scale: 1, duration: 0.25, ease: "power2.out" },
        0.7
      );
      tl.to(subWordmarkRef.current, { opacity: 1, y: 0, duration: 0.3, ease: "power2.out" }, 0.78);
      tl.to(ringRef.current, { strokeDashoffset: 0, duration: 1.75, ease: "none" }, 0.72);

      tl.to(num3Ref.current, { opacity: 1, y: 0, scale: 1, duration: 0.18 }, 0.72);
      tl.to(num3Ref.current, { opacity: 0, y: -14, scale: 1.04, duration: 0.14, ease: "power2.in" }, 1.18);

      tl.to(num2Ref.current, { opacity: 1, y: 0, scale: 1, duration: 0.18 }, 1.32);
      tl.to(num2Ref.current, { opacity: 0, y: -14, scale: 1.04, duration: 0.14, ease: "power2.in" }, 1.78);

      tl.to(num1Ref.current, { opacity: 1, y: 0, scale: 1, duration: 0.18 }, 1.92);
      tl.to(num1Ref.current, { opacity: 0, y: -14, scale: 1.04, duration: 0.14, ease: "power2.in" }, 2.38);

      // 2.5 – 3.15s : Brand Reveal (93% dark overlay)
      tl.to(
        [countdownWrapRef.current, subWordmarkRef.current],
        { opacity: 0, scale: 0.96, duration: 0.22, ease: "power2.in" },
        2.44
      );
      tl.to(brandBackdropRef.current, { opacity: 0.93, duration: 0.52, ease: "power2.inOut" }, 2.46);
      tl.set(brandStageRef.current, { opacity: 1 }, 2.54);
      tl.to(
        brandTitleRef.current,
        { clipPath: "inset(0 0 0% 0)", y: 0, duration: 0.45, ease: "power4.out" },
        2.56
      );
      tl.to(brandRuleRef.current, { scaleX: 1, duration: 0.32, ease: "power3.out" }, 2.72);
      tl.to(brandTaglineRef.current, { opacity: 1, y: 0, duration: 0.34, ease: "power3.out" }, 2.8);

      // ------------------------------------------------------------------
      // SHOT 02 (3.15 – 4.75s) : Photorealistic Velvet Theatre Curtains
      // ------------------------------------------------------------------
      // Smoothly close/bring in the full-screen velvet curtains
      tl.to(brandStageRef.current, { opacity: 0, duration: 0.28, ease: "power2.in" }, 3.12);
      tl.to(curtainStageRef.current, { opacity: 1, duration: 0.36, ease: "power2.out" }, 3.14);

      // While curtains are 100% closed, clear poster wall & dark backdrop so TemporaryHero is directly behind
      tl.set([wallRef.current, brandBackdropRef.current, rootRef.current], {
        backgroundColor: "transparent",
      }, 3.52);
      tl.set([wallRef.current, brandBackdropRef.current], { opacity: 0 }, 3.52);

      // Hold closed curtain composition briefly (3.50 -> 3.82s), then open gracefully from center
      tl.to(skipBtnRef.current, { opacity: 0, duration: 0.25, pointerEvents: "none" }, 3.80);

      tl.to(
        curtainLeftWrapRef.current,
        { xPercent: -98, duration: 1.08, ease: "power3.inOut" },
        3.82
      );
      tl.to(
        curtainRightWrapRef.current,
        { xPercent: 98, duration: 1.08, ease: "power3.inOut" },
        3.82
      );
      // Controlled fabric gathering & compression toward outer edges
      tl.to(
        curtainLeftImgRef.current,
        { scaleX: 0.56, scaleY: 1.02, xPercent: -6, duration: 1.08, ease: "power2.inOut" },
        3.82
      );
      tl.to(
        curtainRightImgRef.current,
        { scaleX: 0.56, scaleY: 1.02, xPercent: 6, duration: 1.08, ease: "power2.inOut" },
        3.82
      );
      // Subtle bottom-hem drag sway during peak draw, settling at outer edge
      tl.to(curtainLeftWrapRef.current, { skewX: 4.2, duration: 0.52, ease: "sine.out" }, 3.84);
      tl.to(curtainLeftWrapRef.current, { skewX: 0, duration: 0.54, ease: "sine.inOut" }, 4.36);
      tl.to(curtainRightWrapRef.current, { skewX: -4.2, duration: 0.52, ease: "sine.out" }, 3.84);
      tl.to(curtainRightWrapRef.current, { skewX: 0, duration: 0.54, ease: "sine.inOut" }, 4.36);
    }, rootRef);

    return () => ctx.revert();
  }, [assetsReady, onComplete]);

  const handleSkip = () => {
    tlRef.current?.kill();
    onComplete();
  };

  return (
    <div
      ref={rootRef}
      role="region"
      aria-label="CineVerse Opening Sequence"
      className="fixed inset-0 z-50 overflow-hidden bg-[#080808] select-none motion-reduce:hidden"
    >
      {/* Oversized Tilted (-27deg) 14-Column Dense Movie Mosaic */}
      <div
        ref={wallRef}
        className="pointer-events-none absolute left-1/2 top-1/2 flex -translate-x-1/2 -translate-y-1/2 -rotate-[27deg] gap-[10px]"
      >
        {POSTER_COLUMNS.map((col, colIdx) => (
          <div
            key={colIdx}
            className="w-[126px] shrink-0 overflow-hidden sm:w-[152px] lg:w-[178px]"
            style={{ marginTop: COLUMN_OFFSETS[colIdx] }}
          >
            <div className="poster-col-track flex flex-col gap-[10px] will-change-transform">
              {[...col, ...col, ...col].map((poster, itemIdx) => (
                <div
                  key={`${colIdx}-${poster.id}-${itemIdx}`}
                  className="poster-tile relative aspect-[2/3] w-full overflow-hidden rounded-[2px] bg-[#121212]"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={poster.src}
                    alt={poster.title}
                    loading={colIdx >= 3 && colIdx <= 10 && itemIdx < 4 ? "eager" : "lazy"}
                    decoding="async"
                    fetchPriority="low"
                    className="h-full w-full object-cover"
                  />
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>

      {/* Smooth Full-Screen Cinematic Black Overlay (1.0 -> 0.62 -> 0.93) */}
      <div
        ref={brandBackdropRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[#080808]"
      />

      {/* 0.7 – 2.5s : Bright White Bold Countdown + Champagne Gold Ring */}
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-6">
        <div
          ref={countdownWrapRef}
          className="relative flex h-56 w-56 items-center justify-center sm:h-64 sm:w-64"
        >
          <svg
            viewBox="0 0 190 190"
            className="relative z-10 h-44 w-44 -rotate-90 sm:h-52 sm:w-52"
            aria-hidden="true"
          >
            <circle
              cx="95"
              cy="95"
              r={RING_RADIUS}
              fill="none"
              stroke="rgba(244, 238, 228, 0.2)"
              strokeWidth="1.25"
            />
            <circle
              ref={ringRef}
              cx="95"
              cy="95"
              r={RING_RADIUS}
              fill="none"
              stroke="#C6A36B"
              strokeWidth="2"
              strokeLinecap="round"
            />
          </svg>

          <div className="font-sans absolute inset-0 z-10 flex items-center justify-center text-6xl font-extrabold tracking-tight text-white sm:text-7xl">
            <span ref={num3Ref} className="absolute">3</span>
            <span ref={num2Ref} className="absolute">2</span>
            <span ref={num1Ref} className="absolute">1</span>
          </div>
        </div>

        <div ref={subWordmarkRef} className="-mt-2 text-center">
          <p
            className="text-xs font-semibold tracking-[0.52em] text-[#C6A36B] uppercase sm:text-sm"
            style={{ fontFamily: "var(--font-display)" }}
          >
            CINEVERSE
          </p>
        </div>
      </div>

      {/* 2.5 – 3.15s : Brand Reveal */}
      <div
        ref={brandStageRef}
        className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-6 text-center"
      >
        <h1
          ref={brandTitleRef}
          className="text-4xl font-semibold tracking-[0.3em] text-[#F4EEE4] uppercase sm:text-6xl md:text-7xl"
          style={{ fontFamily: "var(--font-display)" }}
        >
          CINEVERSE
        </h1>
        <div ref={brandRuleRef} className="my-5 h-[1px] w-28 origin-center bg-[#C6A36B]" />
        <p
          ref={brandTaglineRef}
          className="text-xs font-light tracking-[0.36em] text-[#C6A36B] uppercase sm:text-sm"
        >
          Beyond the screen.
        </p>
      </div>

      {/* Shot 02 : Photorealistic Deep Burgundy Velvet Theatre Curtains */}
      <div
        ref={curtainStageRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-30 overflow-hidden"
      >
        {/* Left Velvet Curtain Half (exact 4K split) */}
        <div
          ref={curtainLeftWrapRef}
          className="absolute inset-y-0 left-0 w-[50.1%] overflow-hidden origin-top-left"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            ref={curtainLeftImgRef}
            src="/curtains/curtain-left.webp"
            alt=""
            className="h-full w-full origin-left object-cover"
          />
        </div>

        {/* Right Velvet Curtain Half (exact 4K split) */}
        <div
          ref={curtainRightWrapRef}
          className="absolute inset-y-0 right-0 w-[50.1%] overflow-hidden origin-top-right"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            ref={curtainRightImgRef}
            src="/curtains/curtain-right.webp"
            alt=""
            className="h-full w-full origin-right object-cover"
          />
        </div>

        {/* Subtle overhead proscenium shadow */}
        <div
          className="absolute inset-x-0 top-0 h-28"
          style={{
            background: "linear-gradient(to bottom, rgba(8,8,8,0.65) 0%, transparent 100%)",
          }}
        />
      </div>

      {/* Skip Intro Button */}
      <button
        ref={skipBtnRef}
        type="button"
        onClick={handleSkip}
        aria-label="Skip opening sequence"
        className="group fixed right-6 bottom-6 z-[60] flex min-w-[206px] cursor-pointer items-center justify-center gap-2.5 rounded-full border border-[#F7F3EE]/25 bg-[#0D090B]/80 px-5 py-2.5 text-[11px] font-semibold tracking-[0.2em] text-[#F7F3EE] uppercase shadow-lg backdrop-blur-md transition-all duration-300 hover:border-[#72132F] hover:bg-[#72132F] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#F7F3EE] sm:right-10 sm:bottom-8"
      >
        <span className="h-1.5 w-1.5 rounded-full bg-[#72132F] transition-colors duration-300 group-hover:bg-[#F7F3EE]" />
        <span>Skip Intro</span>
        <svg
          width="12"
          height="12"
          viewBox="0 0 12 12"
          fill="none"
          aria-hidden="true"
          className="transition-transform duration-300 group-hover:translate-x-0.5"
        >
          <path
            d="M2.5 2.5L6 6L2.5 9.5M6.5 2.5L10 6L6.5 9.5"
            stroke="currentColor"
            strokeWidth="1.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </button>
    </div>
  );
}
