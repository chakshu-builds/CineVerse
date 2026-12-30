"use client";

import Image from "next/image";

import { useHydrated } from "@/hooks/useHydrated";
import { useCheckout } from "./useCheckout";
import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Armchair,
  ArrowLeft,
  ArrowRight,
  Calendar,
  Check,
  ChevronDown,
  Clock,
  CreditCard,
  Landmark,
  Loader2,
  Lock,
  MapPin,
  ShieldCheck,
} from "lucide-react";
import { getMovieBySlugOrId } from "@/features/movies/catalogue";
import { CineVerseLogo } from "@/components/brand/CineVerseLogo";
import {
  completeSimulatedPayment,
} from "@/services/checkoutService";
import {
  formatInrFromPaise,
  formatShowDate,
  formatShowTime,
} from "@/utils/formatters";

type PaymentMethod = "upi" | "card" | "netbanking";

function UpiTriangleIcon() {
  return (
    <svg
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      <path d="M9 4L19 12L9 20L12.2 12L9 4Z" fill="#0B8A42" />
      <path d="M5 4L15 12L5 20L8.2 12L5 4Z" fill="#E67E22" />
    </svg>
  );
}

export function PaymentView() {
  if (!useHydrated()) {
    return (
      <div className="flex min-h-[100dvh] items-center justify-center bg-[#080808] font-sans text-sm text-[#A39C94]">
        Preparing payment options…
      </div>
    );
  }

  return <PaymentViewContent />;
}

function PaymentViewContent() {
  const router = useRouter();
  const { session, expired, setExpired, remainingSec } = useCheckout();
  const loadError = session || expired ? null : "No active booking session. Please select seats first.";

  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("upi");
  const paymentInProgress = React.useRef(false);
  const [processing, setProcessing] = useState(false);
  const [payError, setPayError] = useState<string | null>(null);
  const [mobileFareOpen, setMobileFareOpen] = useState(false);

  const needsDetails = Boolean(session && !session.customer && !expired);
  useEffect(() => {
    if (needsDetails) router.replace("/booking/details");
  }, [needsDetails, router]);

  const handlePay = () => {
    if (paymentInProgress.current || expired || !session?.customer) return;
    paymentInProgress.current = true;
    setProcessing(true);
    setPayError(null);

    try {
      const result = completeSimulatedPayment(paymentMethod);
      if (!result.ok || !result.ticket) {
        if (result.error?.includes("expired")) {
          setExpired(true);
        } else {
          setPayError(
            result.error || "Simulated payment failed. Please try again."
          );
        }
        paymentInProgress.current = false;
        setProcessing(false);
        return;
      }

      router.push(
        `/booking/success/${encodeURIComponent(result.ticket.bookingRef)}`
      );
    } catch {
      paymentInProgress.current = false;
      setPayError("Network error while confirming your booking. Please retry.");
      setProcessing(false);
    }
  };

  const mm = String(Math.floor(remainingSec / 60)).padStart(2, "0");
  const ss = String(remainingSec % 60).padStart(2, "0");
  const isWarningTime = remainingSec > 0 && remainingSec < 60;
  const returnHref = session?.returnUrl || "/imax";

  if (needsDetails) {
    return (
      <div className="flex min-h-[100dvh] items-center justify-center bg-[#080808] font-sans text-sm text-[#A39C94]">
        Preparing payment options…
      </div>
    );
  }

  if (loadError || !session) {
    return (
      <div className="flex min-h-[100dvh] flex-col items-center justify-center bg-[#080808] px-6 text-center text-[#F4EEE4]">
        <CineVerseLogo compact />
        <h1 className="mt-8 font-serif text-3xl font-semibold">
          Session Unavailable
        </h1>
        <p className="mt-2 max-w-md font-sans text-sm text-[#A39C94]">
          {loadError || "Please select your seats again."}
        </p>
        <Link
          href="/"
          className="mt-6 inline-flex min-h-[48px] items-center rounded-[10px] bg-[#650E24] px-6 font-sans text-sm font-medium text-[#F4EEE4]"
        >
          Browse Movies
        </Link>
      </div>
    );
  }

  const methods: Array<{
    id: PaymentMethod;
    title: string;
    brands?: React.ReactNode;
    subtitle?: string;
    icon: React.ReactNode;
  }> = [
    {
      id: "upi",
      title: "UPI",
      brands: (
        <div className="mt-1 flex flex-wrap items-center gap-2.5 font-sans text-[12.5px] text-[#F4EEE4]/85">
          <span className="inline-flex items-center gap-1 font-medium">
            <span className="font-bold text-[#4285F4]">G</span> Pay
          </span>
          <span className="text-white/25">|</span>
          <span className="inline-flex items-center gap-1 font-medium">
            <span className="inline-flex h-4 w-4 items-center justify-center rounded-full bg-[#5F259F] text-[9px] font-bold text-white">
              पे
            </span>
            PhonePe
          </span>
          <span className="text-white/25">|</span>
          <span className="font-bold tracking-tight">
            <span className="text-[#002970]">Pay</span>
            <span className="text-[#00BAF2]">tm</span>
          </span>
        </div>
      ),
      icon: (
        <div className="flex items-center gap-1 font-sans text-[13px] font-extrabold italic tracking-tight text-[#F4EEE4]">
          <span>UPI</span>
          <UpiTriangleIcon />
        </div>
      ),
    },
    {
      id: "card",
      title: "Credit or debit card",
      brands: (
        <div className="mt-1 flex flex-wrap items-center gap-2.5 font-sans text-[12.5px]">
          <span className="font-extrabold italic tracking-wide text-[#F4EEE4]">
            VISA
          </span>
          <span className="text-white/25">|</span>
          <span className="inline-flex items-center">
            <span className="h-3.5 w-3.5 rounded-full bg-[#EB001B]" />
            <span className="-ml-1.5 h-3.5 w-3.5 rounded-full bg-[#F79E1B]/90" />
          </span>
          <span className="text-white/25">|</span>
          <span className="inline-flex items-center gap-0.5 font-bold italic text-[#F4EEE4]">
            RuPay
            <span className="inline-block h-2 w-2 rotate-45 bg-gradient-to-tr from-[#E67E22] to-[#0B8A42]" />
          </span>
        </div>
      ),
      icon: (
        <CreditCard
          className="h-6 w-6 text-[#F4EEE4]/85"
          strokeWidth={1.6}
        />
      ),
    },
    {
      id: "netbanking",
      title: "Net banking",
      subtitle: "Select your bank.",
      icon: (
        <Landmark className="h-6 w-6 text-[#F4EEE4]/85" strokeWidth={1.6} />
      ),
    },
  ];

  const bgSrc =
    getMovieBySlugOrId(session.movieSlug)?.backdrop || session.posterSrc;

  return (
    <div className="relative min-h-[100dvh] overflow-x-hidden bg-[#080808] text-[#F4EEE4]">
      {/* Dynamic Blurred Landscape Movie Backdrop + 85% Obsidian & Burgundy Gradient */}
      {bgSrc && (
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
      )}

      {/* Header matching Booking Details */}
      <header className="sticky top-0 z-30 border-b border-white/10 bg-[#080808]/45 backdrop-blur-xl">
        <div className="mx-auto flex h-[58px] max-w-[1220px] items-center justify-between gap-3 px-4 sm:px-6 lg:px-10">
          <div className="shrink-0">
            <CineVerseLogo compact />
          </div>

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
              <span className="inline-flex h-6 w-6 items-center justify-center rounded-full border border-[#C6A36B] bg-[#C6A36B]/15">
                <Check className="h-3.5 w-3.5" strokeWidth={2.4} />
              </span>
              <span className="font-medium">Details</span>
            </span>

            <span className="h-[1px] w-12 bg-[#C6A36B]/70" />

            <span className="inline-flex items-center gap-2 text-[#C6A36B]">
              <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-[#C6A36B] text-xs font-bold text-[#080808]">
                3
              </span>
              <span className="font-semibold">Payment</span>
            </span>
          </nav>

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

        <div className="flex items-center justify-center gap-2 border-t border-[#C6A36B]/10 px-4 py-2 font-sans text-[11px] md:hidden">
          <span className="text-[#C6A36B]">✓ Seats</span>
          <span className="text-[#C6A36B]/60">—</span>
          <span className="text-[#C6A36B]">✓ Details</span>
          <span className="text-[#C6A36B]/60">—</span>
          <span className="font-semibold text-[#C6A36B]">3 Payment</span>
        </div>
      </header>

      <main className="relative z-10 mx-auto grid max-w-[1220px] grid-cols-1 items-center gap-8 px-4 pb-28 pt-5 sm:px-6 lg:min-h-[calc(100dvh-58px)] lg:grid-cols-[1.04fr_0.96fr] lg:gap-14 lg:px-10 lg:py-6">
        {/* Left Column — Payment Methods */}
        <section>
          <Link
            href="/booking/details"
            className="inline-flex items-center gap-2 font-sans text-[13.5px] font-medium text-[#C6A36B] transition-colors hover:text-[#F4EEE4]"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Back to details</span>
          </Link>

          <h1 className="mt-4 font-display text-[40px] font-semibold leading-[1.04] tracking-[-0.01em] text-[#F4EEE4] sm:text-[50px]">
            Payment
          </h1>
          <p className="mt-2 font-sans text-[14.5px] text-[#A39C94]">
            Choose a payment method to simulate your booking.
          </p>

          <div
            role="radiogroup"
            aria-label="Simulated payment methods"
            className="mt-6 space-y-3.5"
          >
            {methods.map((m) => {
              const selected = paymentMethod === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  disabled={processing}
                  onClick={() => setPaymentMethod(m.id)}
                  className={`flex min-h-[78px] w-full cursor-pointer items-center justify-between gap-4 rounded-[14px] border px-5 py-3.5 text-left backdrop-blur-md transition-all duration-[250ms] ${
                    selected
                      ? "border-[#C6A36B] bg-gradient-to-r from-[#2D0A14]/90 via-[#1C0910]/85 to-[#141414]/85"
                      : "border-white/15 bg-[#141414]/65 hover:border-[#C6A36B]/50"
                  }`}
                >
                  <div className="flex items-center gap-5">
                    <div className="flex w-14 shrink-0 items-center justify-center">
                      {m.icon}
                    </div>
                    <span className="hidden h-9 w-px bg-white/10 sm:block" />
                    <div>
                      <p className="font-sans text-[16px] font-semibold text-[#F4EEE4]">
                        {m.title}
                      </p>
                      {m.brands}
                      {m.subtitle && (
                        <p className="mt-0.5 font-sans text-[13px] text-[#A39C94]">
                          {m.subtitle}
                        </p>
                      )}
                    </div>
                  </div>

                  {/* Radio Indicator */}
                  <span
                    className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border transition-colors duration-[250ms] ${
                      selected
                        ? "border-[#C6A36B]"
                        : "border-white/25"
                    }`}
                  >
                    {selected && (
                      <span className="h-3 w-3 rounded-full bg-[#C6A36B]" />
                    )}
                  </span>
                </button>
              );
            })}
          </div>

          <p className="mt-5 flex items-center gap-2.5 font-sans text-[13.5px] text-[#C6A36B]/90">
            <ShieldCheck className="h-4 w-4 shrink-0" strokeWidth={1.8} />
            <span>Simulated payment. No real charge or cinema admission.</span>
          </p>

          {payError && (
            <div
              role="alert"
              className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-[10px] border border-[#E57373]/45 bg-[#650E24]/35 px-4 py-3 font-sans text-[13px] text-[#F4EEE4]"
            >
              <span>{payError}</span>
              <button
                type="button"
                onClick={() => void handlePay()}
                className="cursor-pointer font-semibold text-[#C6A36B] underline underline-offset-4"
              >
                Retry payment
              </button>
            </div>
          )}
        </section>

        {/* Right Column — Frosted-Glass Cinema Ticket Summary (matching Booking Details) */}
        <aside>
          <div
            className="relative rounded-[24px] bg-[#141414]/76 shadow-[0_24px_64px_rgba(0,0,0,0.72)] backdrop-blur-[24px]"
            style={{
              border: "1px solid rgba(198,163,107,0.65)",
            }}
          >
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
                      <Armchair className="h-4 w-4 shrink-0 text-[#A39C94]" />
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

            <div className="px-5 pt-4 pb-6 sm:px-7">
              <button
                type="button"
                onClick={() => setMobileFareOpen((v) => !v)}
                className="flex w-full items-center justify-between py-1 font-sans text-[13px] text-[#A39C94] sm:hidden"
              >
                <span>View price breakdown</span>
                <ChevronDown
                  className={`h-4 w-4 transition-transform ${
                    mobileFareOpen ? "rotate-180" : ""
                  }`}
                />
              </button>

              <div
                className={`space-y-2 font-sans text-[14px] ${
                  mobileFareOpen ? "mt-2 block" : "hidden sm:block"
                }`}
              >
                {session.feePaise > 0 && (
                  <div className="flex items-center justify-between text-[#A39C94]">
                    <span>Convenience fee</span>
                    <span className="tabular-nums text-[#F4EEE4]/90">
                      {formatInrFromPaise(session.feePaise)}
                    </span>
                  </div>
                )}
              </div>

              <div className="my-4 hidden border-b border-white/10 sm:block" />

              <div className="mt-3 flex items-baseline justify-between sm:mt-0">
                <span className="font-display text-[26px] font-semibold text-[#F4EEE4]">
                  Total payable
                </span>
                <span className="font-sans text-[34px] leading-none font-bold lining-nums tabular-nums text-[#C6A36B]">
                  {formatInrFromPaise(session.totalPaise)}
                </span>
              </div>

              <button
                type="button"
                disabled={processing || expired}
                onClick={() => void handlePay()}
                className="group mt-5 hidden h-[56px] w-full cursor-pointer items-center justify-center gap-2.5 rounded-[12px] bg-[#650E24] font-sans text-[16px] font-bold text-[#F4EEE4] transition-all duration-[250ms] hover:bg-[#7A132D] disabled:cursor-not-allowed disabled:opacity-60 lg:flex"
              >
                {processing ? (
                  <>
                    <Loader2 className="h-5 w-5 animate-spin" />
                    <span>Confirming booking…</span>
                  </>
                ) : (
                  <>
                    <Lock className="h-4 w-4 shrink-0" strokeWidth={2} />
                    <span>Pay {formatInrFromPaise(session.totalPaise)}</span>
                    <ArrowRight className="h-5 w-5 transition-transform duration-[250ms] group-hover:translate-x-1" />
                  </>
                )}
              </button>

            </div>
          </div>
        </aside>
      </main>

      {/* Mobile Sticky Bottom Pay Bar */}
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
            type="button"
            disabled={processing || expired}
            onClick={() => void handlePay()}
            className="inline-flex min-h-[50px] flex-1 max-w-[230px] cursor-pointer items-center justify-center gap-2 rounded-[10px] bg-[#650E24] px-5 font-serif text-[17px] font-semibold text-[#F4EEE4] transition-colors hover:bg-[#7A132D] disabled:opacity-60"
          >
            {processing ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Confirming…</span>
              </>
            ) : (
              <>
                <span>Pay {formatInrFromPaise(session.totalPaise)}</span>
                <ArrowRight className="h-4 w-4" />
              </>
            )}
          </button>
        </div>
      </div>

      {/* Hold Expired Modal */}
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
              className="mt-6 inline-flex min-h-[48px] w-full items-center justify-center rounded-[10px] bg-[#650E24] px-6 font-serif text-[17px] font-semibold text-[#F4EEE4]"
            >
              Choose seats again
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
