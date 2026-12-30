"use client";

import Image from "next/image";

import { useRouteIntent } from "@/hooks/useRouteIntent";

import { useHydrated } from "@/hooks/useHydrated";
import { useCheckout } from "./useCheckout";
import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Armchair,
  ArrowLeft,
  ArrowRight,
  Calendar,
  Check,
  Clock,
  Mail,
  MapPin,
  Phone,
  User,
} from "lucide-react";
import { getMovieBySlugOrId } from "@/features/movies/catalogue";
import { CineVerseLogo } from "@/components/brand/CineVerseLogo";
import {
  CHECKOUT_DRAFT_KEY,
  updateCheckoutCustomerDetails,
} from "@/services/checkoutService";
import type { CheckoutSessionPayload } from "@/services/types";
import {
  formatInrFromPaise,
  formatShowDate,
  formatShowTime,
} from "@/utils/formatters";

function readDraft(session: CheckoutSessionPayload | null) {
  if (!session) return;
  if (session.customer) {
    const { fullName, email, phone } = session.customer;
    return { fullName, email, mobile: phone.replace(/^\+91/, "") };
  }
  try {
    const raw = sessionStorage.getItem(CHECKOUT_DRAFT_KEY);
    if (!raw) return;
    const draft = JSON.parse(raw) as Partial<Record<"checkoutId" | "fullName" | "email" | "mobile", string>>;
    if (draft?.checkoutId === session.checkoutId) {
      return {
        fullName: typeof draft.fullName === "string" ? draft.fullName : "",
        email: typeof draft.email === "string" ? draft.email : "",
        mobile: typeof draft.mobile === "string" ? draft.mobile : "",
      };
    }
  } catch {
    // Storage may be unavailable.
  }
}

export function BookingDetailsView() {
  if (!useHydrated()) {
    return (
      <div className="flex min-h-[100dvh] items-center justify-center bg-[#080808] font-sans text-sm text-[#A39C94]">
        Preparing your booking details…
      </div>
    );
  }

  return <BookingDetailsViewContent />;
}

function BookingDetailsViewContent() {
  const router = useRouter();
  const prefetch = useRouteIntent();
  const { session, expired, setExpired, remainingSec } = useCheckout();
  const loadError = session || expired ? null : "No active seat selection found. Please select seats first.";

  const [draft] = useState(() => expired ? undefined : readDraft(session));
  const [fullName, setFullName] = useState(draft?.fullName ?? "");
  const [email, setEmail] = useState(draft?.email ?? "");
  const [mobile, setMobile] = useState(draft?.mobile ?? "");
  const nameInputRef = React.useRef<HTMLInputElement | null>(null);
  const emailInputRef = React.useRef<HTMLInputElement | null>(null);
  const mobileInputRef = React.useRef<HTMLInputElement | null>(null);
  const [touched, setTouched] = useState<{
    fullName?: boolean;
    email?: boolean;
    mobile?: boolean;
  }>({});
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  // Persist form draft across navigation ONLY for the active checkoutId
  useEffect(() => {
    if (!session?.checkoutId) return;
    try {
      sessionStorage.setItem(
        CHECKOUT_DRAFT_KEY,
        JSON.stringify({
          checkoutId: session.checkoutId,
          fullName,
          email,
          mobile,
        })
      );
    } catch {
      // Ignore storage errors
    }
  }, [session?.checkoutId, fullName, email, mobile]);

  const errors = useMemo(() => {
    const trimmedName = fullName.trim();
    const trimmedEmail = email.trim();
    const digits = mobile.replace(/\D/g, "");

    const nameErr =
      trimmedName.length < 2
        ? "Please enter your full name."
        : !/^[\p{L}\p{M}][\p{L}\p{M}\s'.-]*$/u.test(trimmedName)
          ? "Please enter a valid name."
          : null;

    const emailErr = !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)
      ? "Please enter a valid email address."
      : null;

    const mobileErr = !/^[6-9]\d{9}$/.test(digits)
      ? "Enter a valid 10-digit Indian mobile number."
      : null;

    return { nameErr, emailErr, mobileErr };
  }, [fullName, email, mobile]);

  const isWarningTime = remainingSec > 0 && remainingSec < 60;
  const mm = String(Math.floor(remainingSec / 60)).padStart(2, "0");
  const ss = String(remainingSec % 60).padStart(2, "0");

  const handleProceed = (e?: React.FormEvent) => {
    e?.preventDefault();
    setTouched({ fullName: true, email: true, mobile: true });
    setSubmitError(null);

    const effectiveName = (nameInputRef.current?.value ?? fullName).trim();
    const effectiveEmail = (emailInputRef.current?.value ?? email).trim();
    const effectiveMobile = (mobileInputRef.current?.value ?? mobile).replace(/\D/g, "");

    if (effectiveName !== fullName) setFullName(effectiveName);
    if (effectiveEmail !== email) setEmail(effectiveEmail);
    if (effectiveMobile !== mobile) setMobile(effectiveMobile);

    if (submitting || expired) return;

    setSubmitting(true);
    try {
      const result = updateCheckoutCustomerDetails({
        fullName: effectiveName,
        email: effectiveEmail,
        phone: effectiveMobile,
      });
      if (!result.ok) {
        if (result.error?.includes("expired")) {
          setExpired(true);
        } else {
          setSubmitError(result.error || "Please check your contact details.");
        }
        setSubmitting(false);
        return;
      }
      router.push("/booking/payment");
    } catch (err) {
      setSubmitError(
        err instanceof Error && err.message
          ? err.message
          : "Unable to validate details. Please try again."
      );
      setSubmitting(false);
    }
  };

  const returnHref = session?.returnUrl || "/imax";

  if (loadError || !session) {
    return (
      <div className="flex min-h-[100dvh] flex-col items-center justify-center bg-[#080808] px-6 text-center text-[#F4EEE4]">
        <CineVerseLogo compact />
        <h1 className="mt-8 font-serif text-3xl font-semibold">
          No Active Seat Selection
        </h1>
        <p className="mt-2 max-w-md font-sans text-sm text-[#A39C94]">
          {loadError || "Please select your seats in the auditorium first."}
        </p>
        <Link
          href="/"
          className="mt-6 inline-flex min-h-[48px] items-center rounded-[10px] bg-[#650E24] px-6 font-sans text-sm font-medium text-[#F4EEE4] transition-colors hover:bg-[#7b122d]"
        >
          Browse Movies
        </Link>
      </div>
    );
  }

  return (
    <div className="relative min-h-[100dvh] overflow-x-hidden bg-[#080808] text-[#F4EEE4]">
      {/* Dynamic Landscape Movie Backdrop + Obsidian & Burgundy Gradient */}
      {(() => {
        const bgSrc =
          getMovieBySlugOrId(session.movieSlug)?.backdrop || session.posterSrc;
        if (!bgSrc) return null;
        return (
          <div
            aria-hidden="true"
            className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
          >
            <Image width={320} height={480} sizes="160px"
              src={bgSrc}
              alt=""
              className="h-full w-full object-cover object-[center_20%] opacity-32 blur-[10px] saturate-[0.55]"
            />
            <div className="absolute inset-0 bg-[#060608]/85" />
            <div
              className="absolute inset-0"
              style={{
                backgroundImage:
                  "radial-gradient(circle at 18% 40%, rgba(101, 14, 36, 0.24) 0%, rgba(8, 8, 8, 0) 56%)",
              }}
            />
          </div>
        );
      })()}

      {/* Checkout Header */}
      <header className="sticky top-0 z-30 border-b border-white/10 bg-[#080808]/45 backdrop-blur-xl">
        <div className="mx-auto flex h-[58px] max-w-[1220px] items-center justify-between gap-3 px-4 sm:px-6 lg:px-10">
          <div className="shrink-0">
            <CineVerseLogo compact />
          </div>

          {/* Horizontal Checkout Progress Indicator */}
          <nav
            aria-label="Checkout progress"
            className="hidden items-center gap-2.5 font-sans text-[13px] md:flex"
          >
            <span className="inline-flex items-center gap-2 text-[#C6A36B]">
              <span className="inline-flex h-6 w-6 items-center justify-center rounded-full border border-[#C6A36B] bg-[#C6A36B]/15">
                <Check className="h-3.5 w-3.5" strokeWidth={2.4} />
              </span>
              <span className="font-medium">Seats</span>
            </span>

            <span className="h-[1px] w-12 bg-[#C6A36B]/70" />

            <span className="inline-flex items-center gap-2 text-[#C6A36B]">
              <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-[#C6A36B] text-xs font-bold text-[#080808]">
                2
              </span>
              <span className="font-semibold">Details</span>
            </span>

            <span className="h-[1px] w-12 bg-[#A39C94]/25" />

            <span className="inline-flex items-center gap-2 text-[#A39C94]">
              <span className="inline-flex h-6 w-6 items-center justify-center rounded-full border border-[#A39C94]/40 text-xs font-medium">
                3
              </span>
              <span>Payment</span>
            </span>
          </nav>

          {/* Live 7-Minute Seat Hold Countdown */}
          <div
            className={`inline-flex shrink-0 items-center gap-2 font-sans text-[13px] font-medium transition-colors ${
              isWarningTime ? "text-[#E57373]" : "text-[#C6A36B]"
            }`}
          >
            <Clock className="h-4 w-4 shrink-0" strokeWidth={1.8} />
            <span className="hidden sm:inline">Seats held for</span>
            <span className="font-mono font-semibold tabular-nums">
              {mm}:{ss}
            </span>
          </div>
        </div>

        {/* Compact Mobile Step Indicator */}
        <div className="flex items-center justify-center gap-2 border-t border-[#C6A36B]/10 px-4 py-2 font-sans text-[11px] md:hidden">
          <span className="text-[#C6A36B]">✓ Seats</span>
          <span className="text-[#A39C94]/40">—</span>
          <span className="font-semibold text-[#C6A36B]">2 Details</span>
          <span className="text-[#A39C94]/40">—</span>
          <span className="text-[#A39C94]">3 Payment</span>
        </div>
      </header>

      {/* Main Two-Column Content */}
      <main className="relative z-10 mx-auto grid max-w-[1220px] grid-cols-1 items-center gap-8 px-4 pb-28 pt-5 sm:px-6 lg:min-h-[calc(100dvh-58px)] lg:grid-cols-[1.04fr_0.96fr] lg:gap-14 lg:px-10 lg:py-6">
        {/* Left Column — Customer Contact Details */}
        <section className="motion-safe:animate-[fadeIn_320ms_ease-out]">
          <Link
            href={returnHref}
            className="inline-flex items-center gap-2 font-sans text-[13.5px] font-medium text-[#C6A36B] transition-colors hover:text-[#F4EEE4]"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Back to seats</span>
          </Link>

          <h1 className="mt-4 font-display text-[40px] font-semibold leading-[1.04] tracking-[-0.01em] text-[#F4EEE4] sm:text-[50px]">
            Booking details
          </h1>
          <p className="mt-2 font-sans text-[14.5px] text-[#A39C94]">
            We&apos;ll send your tickets to these contact details.
          </p>

          <form
            id="booking-details-form"
            onSubmit={handleProceed}
            noValidate
            autoComplete="off"
            className="mt-6 space-y-4"
          >
            {/* Full Name */}
            <div>
              <label
                htmlFor="checkout-full-name"
                className="mb-1.5 block font-sans text-[13.5px] font-semibold text-[#F4EEE4]"
              >
                Full name
              </label>
              <div
                className={`flex h-[56px] items-center gap-3.5 rounded-[10px] border bg-[#080808]/55 px-4 backdrop-blur-md transition-colors ${
                  touched.fullName && errors.nameErr
                    ? "border-[#E57373]"
                    : "border-[#A39C94]/35 focus-within:border-[#C6A36B]"
                }`}
              >
                <User
                  className="h-5 w-5 shrink-0 text-[#A39C94]"
                  strokeWidth={1.6}
                />
                <input
                  ref={nameInputRef}
                  id="checkout-full-name"
                  type="text"
                  autoComplete="off"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  onBlur={() => setTouched((t) => ({ ...t, fullName: true }))}
                  placeholder="Enter your full name"
                  className="h-full w-full bg-transparent font-sans text-base sm:text-[15px] text-[#F4EEE4] placeholder:text-[#A39C94]/70 focus:outline-none"
                />
              </div>
              {touched.fullName && errors.nameErr && (
                <p className="mt-1.5 font-sans text-[12px] text-[#E57373]">
                  {errors.nameErr}
                </p>
              )}
            </div>

            {/* Email Address */}
            <div>
              <label
                htmlFor="checkout-email"
                className="mb-2 block font-sans text-[14px] font-semibold text-[#F4EEE4]"
              >
                Email address
              </label>
              <div
                className={`flex h-[56px] items-center gap-3.5 rounded-[10px] border bg-[#080808]/55 px-4 backdrop-blur-md transition-colors ${
                  touched.email && errors.emailErr
                    ? "border-[#E57373]"
                    : "border-[#A39C94]/35 focus-within:border-[#C6A36B]"
                }`}
              >
                <Mail
                  className="h-5 w-5 shrink-0 text-[#A39C94]"
                  strokeWidth={1.6}
                />
                <input
                  ref={emailInputRef}
                  id="checkout-email"
                  type="email"
                  autoComplete="off"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  onBlur={() => setTouched((t) => ({ ...t, email: true }))}
                  placeholder="you@example.com"
                  className="h-full w-full bg-transparent font-sans text-base sm:text-[15px] text-[#F4EEE4] placeholder:text-[#A39C94]/70 focus:outline-none"
                />
              </div>
              {touched.email && errors.emailErr && (
                <p className="mt-1.5 font-sans text-[12px] text-[#E57373]">
                  {errors.emailErr}
                </p>
              )}
            </div>

            {/* Mobile Number (+91 prefix) */}
            <div>
              <label
                htmlFor="checkout-mobile"
                className="mb-2 block font-sans text-[14px] font-semibold text-[#F4EEE4]"
              >
                Mobile number
              </label>
              <div
                className={`flex h-[56px] items-center gap-3.5 rounded-[10px] border bg-[#080808]/55 px-4 backdrop-blur-md transition-colors ${
                  touched.mobile && errors.mobileErr
                    ? "border-[#E57373]"
                    : "border-[#A39C94]/35 focus-within:border-[#C6A36B]"
                }`}
              >
                <Phone
                  className="h-5 w-5 shrink-0 text-[#A39C94]"
                  strokeWidth={1.6}
                />
                <span className="font-sans text-[15px] font-medium text-[#F4EEE4]">
                  +91
                </span>
                <span className="h-6 w-[1px] bg-[#A39C94]/30" />
                <input
                  ref={mobileInputRef}
                  id="checkout-mobile"
                  type="tel"
                  inputMode="numeric"
                  autoComplete="off"
                  maxLength={10}
                  value={mobile}
                  onChange={(e) =>
                    setMobile(e.target.value.replace(/\D/g, "").slice(0, 10))
                  }
                  onBlur={() => setTouched((t) => ({ ...t, mobile: true }))}
                  placeholder="Enter mobile number"
                  className="h-full w-full bg-transparent font-sans text-base sm:text-[15px] text-[#F4EEE4] placeholder:text-[#A39C94]/70 focus:outline-none"
                />
              </div>
              {touched.mobile && errors.mobileErr && (
                <p className="mt-1.5 font-sans text-[12px] text-[#E57373]">
                  {errors.mobileErr}
                </p>
              )}
            </div>

            {submitError && (
              <p
                role="alert"
                className="rounded-lg border border-[#E57373]/40 bg-[#650E24]/30 px-4 py-2.5 font-sans text-[13px] text-[#F4EEE4]"
              >
                {submitError}
              </p>
            )}
          </form>
        </section>

        {/* Right Column — Frosted-Glass Ticket Order Summary Card */}
        <aside className="motion-safe:animate-[fadeIn_420ms_ease-out]">
          <div
            className="relative rounded-[24px] bg-[#141414]/76 shadow-[0_24px_64px_rgba(0,0,0,0.72)] backdrop-blur-[24px]"
            style={{
              border: "1px solid rgba(198,163,107,0.65)",
            }}
          >
            {/* Top Movie & Screening Details */}
            <div className="flex items-start gap-5 p-5 sm:p-6">
              <Image width={320} height={480} sizes="160px"
                src={session.posterSrc}
                alt={session.movieTitle}
                className="h-[144px] w-[98px] shrink-0 rounded-[12px] border border-[#C6A36B]/30 object-cover sm:h-[154px] sm:w-[106px]"
              />

              <div className="min-w-0 pt-0.5">
                <h2 className="font-display text-[28px] font-semibold leading-[1.08] text-[#F4EEE4] sm:text-[34px]">
                  {session.movieTitle}
                </h2>
                <p className="mt-1.5 font-sans text-[13.5px] text-[#A39C94]">
                  {session.language} <span className="mx-1.5">•</span>{" "}
                  {session.format}
                </p>

                <div className="mt-3.5 space-y-1.5 font-sans text-[13.5px] text-[#F4EEE4]/90">
                  <p className="flex items-center gap-2.5">
                    <MapPin className="h-4 w-4 shrink-0 text-[#A39C94]" />
                    <span className="truncate">
                      {session.auditoriumName}, {session.city}
                    </span>
                  </p>
                  <p className="flex items-center gap-2.5">
                    <Calendar className="h-4 w-4 shrink-0 text-[#A39C94]" />
                    <span>
                      {formatShowDate(session.screeningDate)} •{" "}
                      {formatShowTime(session.showtime)}
                    </span>
                  </p>
                </div>
              </div>
            </div>

            {/* Dotted Ticket Perforation with Continuous Curved Gold Notches */}
            <div className="relative flex h-[24px] items-center px-6 sm:px-7">
              <svg
                aria-hidden="true"
                viewBox="0 0 14 26"
                className="pointer-events-none absolute -left-[1px] top-1/2 h-[26px] w-[14px] -translate-y-1/2"
              >
                <path
                  d="M0 0 A12 12 0 0 1 0 24"
                  transform="translate(0, 1)"
                  fill="rgba(8,8,10,0.92)"
                  stroke="rgba(198,163,107,0.65)"
                  strokeWidth="1"
                />
              </svg>
              <div className="w-full border-b border-dotted border-[#A39C94]/45" />
              <svg
                aria-hidden="true"
                viewBox="0 0 14 26"
                className="pointer-events-none absolute -right-[1px] top-1/2 h-[26px] w-[14px] -translate-y-1/2"
              >
                <path
                  d="M14 0 A12 12 0 0 0 14 24"
                  transform="translate(0, 1)"
                  fill="rgba(8,8,10,0.92)"
                  stroke="rgba(198,163,107,0.65)"
                  strokeWidth="1"
                />
              </svg>
            </div>

            {/* Selected Seats Grouped by Category + Right-Aligned Prices */}
            <div className="px-5 pt-4 pb-4 sm:px-7">
              <div className="mb-2 flex justify-end">
                <Link
                  href={returnHref}
                  className="font-sans text-[12.5px] font-medium text-[#C6A36B] underline underline-offset-4 transition-colors hover:text-[#F4EEE4]"
                >
                  Edit seats
                </Link>
              </div>
              <div className="space-y-2.5">
                {session.lineItems.map((item) => (
                  <div
                    key={`${item.category}-${item.unitPricePaise}`}
                    className="flex flex-wrap items-center justify-between gap-2"
                  >
                    <div className="flex flex-wrap items-center gap-2.5">
                      <Armchair
                        className="h-4 w-4 shrink-0 text-[#A39C94]"
                        strokeWidth={1.7}
                      />
                      <span className="font-sans text-[14px] text-[#A39C94]">
                        {item.category}
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {item.seatCodes.map((code) => (
                          <span
                            key={code}
                            className="rounded-[6px] border border-[#7D2239] bg-[#650E24] px-2.5 py-0.5 font-sans text-[12px] font-semibold text-[#F4EEE4]"
                          >
                            {code}
                          </span>
                        ))}
                      </div>
                    </div>

                    <span className="font-sans text-[14px] font-medium tabular-nums text-[#F4EEE4]">
                      {formatInrFromPaise(item.totalPaise)}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="mx-5 border-b border-white/10 sm:mx-7" />

            {/* Convenience Fee & Total Payable */}
            <div className="px-5 pt-4 pb-6 sm:px-7">
              {session.feePaise > 0 && (
                <div className="flex items-center justify-between font-sans text-[14px] text-[#A39C94]">
                  <span>Convenience fee</span>
                  <span className="tabular-nums text-[#F4EEE4]/90">
                    {formatInrFromPaise(session.feePaise)}
                  </span>
                </div>
              )}

              <div className="my-4 border-b border-white/10" />

              <div className="flex items-baseline justify-between">
                <span className="font-display text-[26px] font-semibold text-[#F4EEE4]">
                  Total payable
                </span>
                <span className="font-sans text-[34px] leading-none font-bold lining-nums tabular-nums text-[#C6A36B]">
                  {formatInrFromPaise(session.totalPaise)}
                </span>
              </div>

              {/* Desktop Proceed to Payment */}
              <button
                onPointerEnter={() => prefetch("/booking/payment")}
                onFocus={() => prefetch("/booking/payment")}
                type="submit"
                form="booking-details-form"
                disabled={submitting || expired}
                className="group mt-5 hidden h-[56px] w-full cursor-pointer items-center justify-center gap-2.5 rounded-[12px] bg-[#650E24] font-sans text-[16px] font-semibold text-[#F4EEE4] transition-all duration-[250ms] hover:bg-[#7A132D] disabled:cursor-not-allowed disabled:opacity-50 lg:flex"
              >
                <span>
                  {submitting ? "Validating details…" : "Proceed to payment"}
                </span>
                <ArrowRight className="h-5 w-5 transition-transform duration-[250ms] group-hover:translate-x-1" />
              </button>
            </div>
          </div>
        </aside>
      </main>

      {/* Mobile Sticky Bottom Bar */}
      <div
        className="fixed inset-x-0 bottom-0 z-30 border-t border-[#C6A36B]/25 bg-[#080808]/95 px-4 pt-3 backdrop-blur-sm lg:hidden"
        style={{ paddingBottom: "calc(12px + env(safe-area-inset-bottom))" }}
      >
        <div className="flex items-center justify-between gap-4">
          <div>
            <p className="font-sans text-[11px] text-[#A39C94]">
              Total payable
            </p>
            <p className="font-serif text-[22px] font-semibold tabular-nums text-[#C6A36B]">
              {formatInrFromPaise(session.totalPaise)}
            </p>
          </div>
          <button
            type="submit"
            form="booking-details-form"
            disabled={submitting || expired}
            className="inline-flex min-h-[50px] flex-1 max-w-[230px] cursor-pointer items-center justify-center gap-2 rounded-[10px] bg-[#650E24] px-5 font-serif text-[17px] font-semibold text-[#F4EEE4] transition-colors hover:bg-[#7A132D] disabled:opacity-50"
          >
            <span>{submitting ? "Validating…" : "Proceed to payment"}</span>
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Seat Hold Expired Modal */}
      {expired && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#080808]/85 px-4 backdrop-blur-sm"
        >
          <div className="w-full max-w-md rounded-[14px] border border-[#C6A36B]/40 bg-[#141414] p-7 text-center shadow-2xl">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full border border-[#C6A36B]/40 bg-[#650E24]/40 text-[#C6A36B]">
              <Clock className="h-5 w-5" />
            </div>
            <h2 className="mt-4 font-serif text-2xl font-semibold text-[#F4EEE4]">
              Your seat reservation has expired.
            </h2>
            <p className="mt-2 font-sans text-sm text-[#A39C94]">
              Please select your seats again to continue.
            </p>
            <Link
              href={returnHref}
              className="mt-6 inline-flex min-h-[48px] w-full items-center justify-center rounded-[10px] bg-[#650E24] px-6 font-serif text-[17px] font-semibold text-[#F4EEE4] transition-colors hover:bg-[#7A132D]"
            >
              Choose seats again
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
