"use client";

import React from "react";

interface TemporaryHeroProps {
  onReplay: () => void;
}

export function TemporaryHero({ onReplay }: TemporaryHeroProps) {
  return (
    <main className="relative flex min-h-screen w-full flex-col justify-between overflow-hidden bg-[#080808] px-6 py-8 text-[#F4EEE4] sm:px-12 sm:py-10">
      {/* Subtle architectural burgundy/gold framing */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "radial-gradient(circle at 50% 38%, rgba(101, 14, 36, 0.24) 0%, rgba(8, 8, 8, 0.92) 62%, #080808 100%)",
        }}
      />

      <header className="relative z-10 flex items-center justify-between border-b border-[#C6A36B]/20 pb-5">
        <div className="flex items-center gap-3">
          <span className="inline-block h-2 w-2 rounded-full bg-[#C6A36B]" />
          <span
            className="text-lg font-semibold tracking-[0.28em] text-[#F4EEE4] uppercase"
            style={{ fontFamily: "var(--font-display)" }}
          >
            CINEVERSE
          </span>
        </div>
        <button
          type="button"
          onClick={onReplay}
          className="cursor-pointer border border-[#C6A36B]/35 px-4 py-1.5 text-[11px] tracking-[0.22em] text-[#C6A36B] uppercase transition-colors hover:border-[#C6A36B] hover:bg-[#650E24]/30 hover:text-[#F4EEE4]"
        >
          Replay Sequence
        </button>
      </header>

      <section className="relative z-10 mx-auto flex max-w-3xl flex-col items-center text-center">
        <p className="mb-4 text-[11px] font-medium tracking-[0.34em] text-[#C6A36B] uppercase">
          Private Screening Architecture
        </p>
        <h1
          className="text-4xl font-semibold tracking-[0.12em] text-[#F4EEE4] uppercase sm:text-6xl md:text-7xl"
          style={{ fontFamily: "var(--font-display)" }}
        >
          Beyond the Screen.
        </h1>
        <div className="my-6 h-[1px] w-24 bg-[#C6A36B]/70" />
        <p className="max-w-xl text-sm leading-relaxed text-[#F4EEE4]/75 sm:text-base">
          Opening sequence complete. This temporary hero stage marks the transition
          point into the full CineVerse auditorium experience.
        </p>
      </section>

      <footer className="relative z-10 flex items-center justify-between border-t border-[#C6A36B]/15 pt-5 text-[11px] tracking-[0.2em] text-[#F4EEE4]/50 uppercase">
        <span>CineVerse · Temporary Hero Stage</span>
        <span>Midnight / Burgundy / Champagne Gold</span>
      </footer>
    </main>
  );
}
