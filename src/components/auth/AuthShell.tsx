"use client";

import React from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";

interface AuthShellProps {
  eyebrow: string;
  title: string;
  subtitle: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
}

export function AuthShell({
  eyebrow,
  title,
  subtitle,
  children,
  footer,
}: AuthShellProps) {
  return (
    <main className="relative min-h-screen bg-[#0D090B] text-[#F7F3EE] selection:bg-[#72132F] selection:text-[#F7F3EE]">
      {/* Subtle cinematic backdrop */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 bg-cover bg-center opacity-20"
        style={{ backgroundImage: "url('/backdrops/doomsday.webp')" }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 bg-[radial-gradient(circle_at_top_right,rgba(114,19,47,0.22),rgba(13,9,11,0.96)_60%)]"
      />

      {/* Minimal Header */}
      <header className="relative z-10 flex h-20 items-center justify-between border-b border-[#F7F3EE]/10 px-6 sm:px-10">
        <Link
          href="/"
          className="flex items-center gap-2 text-xs font-medium tracking-[0.14em] text-[#C9B9BE] uppercase transition-colors hover:text-[#F7F3EE]"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Back to Theatre</span>
        </Link>

        <Link
          href="/"
          className="text-sm font-semibold tracking-[0.26em] text-[#F7F3EE] uppercase"
          style={{ fontFamily: "var(--font-display)" }}
        >
          CINEVERSE
        </Link>

        <Link
          href="/bookings"
          className="text-xs font-medium tracking-[0.12em] text-[#C9B9BE] uppercase transition-colors hover:text-[#F7F3EE]"
        >
          Guest Passes
        </Link>
      </header>

      <div className="relative z-10 mx-auto flex min-h-[calc(100vh-5rem)] max-w-lg flex-col justify-center px-5 py-10">
        <div className="rounded-lg border border-[#F7F3EE]/12 bg-[#0D090B]/95 p-7 sm:p-9">
          <p className="text-[11px] font-semibold tracking-[0.22em] text-[#C87890] uppercase">
            {eyebrow}
          </p>
          <h1
            className="mt-2 text-3xl font-semibold text-[#F7F3EE] sm:text-4xl"
            style={{ fontFamily: "var(--font-display)" }}
          >
            {title}
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-[#C9B9BE]">
            {subtitle}
          </p>

          <div className="mt-6">{children}</div>

          {footer && (
            <div className="mt-6 border-t border-[#F7F3EE]/10 pt-5 text-xs text-[#C9B9BE]">
              {footer}
            </div>
          )}
        </div>
      </div>
    </main>
  );
}
