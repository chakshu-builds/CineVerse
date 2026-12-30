"use client";

import Link from "next/link";
import { CineVerseLogo } from "@/components/brand/CineVerseLogo";

export default function AdminDisabledPage() {
  return (
    <div className="flex min-h-[100dvh] flex-col items-center justify-center bg-[#080808] px-6 text-center text-[#F4EEE4]">
      <CineVerseLogo compact />
      <p className="mt-6 font-sans text-xs font-semibold tracking-[0.18em] text-[#C6A36B] uppercase">
        Standalone Frontend Mode
      </p>
      <h1
        className="mt-2 text-2xl font-semibold sm:text-3xl"
        style={{ fontFamily: "Cambria, Georgia, serif" }}
      >
        Admin Console Unavailable
      </h1>
      <p className="mt-3 max-w-md font-sans text-sm text-[#A39C94]">
        CineVerse is currently running as a standalone frontend application
        without backend server or database dependencies.
      </p>
      <div className="mt-6 flex flex-wrap justify-center gap-3">
        <Link
          href="/"
          className="rounded-lg bg-[#650E24] px-5 py-2.5 font-sans text-sm font-medium text-[#F4EEE4] transition hover:bg-[#7A132D]"
        >
          Back to Home
        </Link>
        <Link
          href="/my-bookings"
          className="rounded-lg border border-[#C6A36B]/35 px-5 py-2.5 font-sans text-sm font-medium text-[#C6A36B] transition hover:border-[#C6A36B]"
        >
          My Bookings
        </Link>
      </div>
    </div>
  );
}
