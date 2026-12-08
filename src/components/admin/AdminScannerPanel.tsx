"use client";

import React, { useEffect, useRef, useState } from "react";
import { Camera, CheckCircle2, QrCode, ShieldAlert, XCircle } from "lucide-react";

interface ScreeningOption {
  id: string;
  movieTitle: string;
  screeningDate: string;
  showtime: string;
  auditoriumName: string;
}

interface ScanResult {
  status:
    | "VALID_ADMITTED"
    | "ALREADY_CHECKED_IN"
    | "CANCELLED"
    | "INCORRECT_SCREENING"
    | "INVALID";
  message: string;
  ticket?: {
    ticketCode: string;
    bookingRef?: string;
    seatCode: string;
    category: string;
    movieTitle: string;
    screeningDate: string;
    showtime: string;
    auditoriumName: string;
    checkedInAt?: string | null;
  };
}

export function AdminScannerPanel({
  screenings,
}: {
  screenings: ScreeningOption[];
}) {
  const [codeOrToken, setCodeOrToken] = useState("");
  const [expectedScreeningId, setExpectedScreeningId] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<ScanResult | null>(null);

  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const stopCamera = () => {
    if (streamRef.current) {
      for (const t of streamRef.current.getTracks()) t.stop();
      streamRef.current = null;
    }
    setCameraActive(false);
  };

  useEffect(() => {
    return () => stopCamera();
  }, []);

  const redeemCode = async (rawValue: string) => {
    const trimmed = rawValue.trim();
    if (!trimmed) return;
    setSubmitting(true);
    try {
      const res = await fetch("/api/admin/tickets/redeem", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          codeOrToken: trimmed,
          ...(expectedScreeningId ? { expectedScreeningId } : {}),
        }),
      });
      const json = (await res.json()) as ScanResult;
      setResult(json);
    } catch {
      setResult({
        status: "INVALID",
        message: "Network error while verifying ticket.",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const startCamera = async () => {
    setCameraError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraError("Camera access is not supported in this browser. Use manual entry below.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "environment" },
      });
      streamRef.current = stream;
      setCameraActive(true);
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
      }, 100);

      // Optional BarcodeDetector QR scanning when supported by Chromium
      const DetectorCtor = (
        window as unknown as {
          BarcodeDetector?: new (opts: { formats: string[] }) => {
            detect: (
              source: HTMLVideoElement
            ) => Promise<Array<{ rawValue: string }>>;
          };
        }
      ).BarcodeDetector;

      if (!DetectorCtor) {
        setCameraError(
          "Live camera preview active. Automatic QR decoding requires Chromium BarcodeDetector; enter code manually if needed."
        );
        return;
      }

      const detector = new DetectorCtor({ formats: ["qr_code"] });
      const tick = async () => {
        if (!streamRef.current || !videoRef.current) return;
        try {
          const codes = await detector.detect(videoRef.current);
          if (codes[0]?.rawValue) {
            setCodeOrToken(codes[0].rawValue);
            stopCamera();
            await redeemCode(codes[0].rawValue);
            return;
          }
        } catch {
          // Ignore single frame detection error
        }
        if (streamRef.current) {
          requestAnimationFrame(tick);
        }
      };
      requestAnimationFrame(tick);
    } catch {
      setCameraError("Camera permission denied or unavailable. Use manual code entry.");
    }
  };

  return (
    <div className="grid gap-6 lg:grid-cols-2">
      <div className="space-y-5 rounded-lg border border-[#F7F3EE]/12 bg-[#120B0E] p-6">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-[11px] font-semibold tracking-[0.18em] text-[#C87890] uppercase">
              Gate Admission
            </p>
            <h2
              className="mt-1 text-2xl font-semibold text-[#F7F3EE]"
              style={{ fontFamily: "var(--font-display)" }}
            >
              Digital Ticket Scanner
            </h2>
          </div>

          <button
            type="button"
            onClick={cameraActive ? stopCamera : startCamera}
            className="inline-flex cursor-pointer items-center gap-2 rounded border border-[#F7F3EE]/20 bg-[#0D090B] px-3.5 py-2 text-xs font-semibold tracking-[0.12em] text-[#F7F3EE] uppercase hover:border-[#72132F]"
          >
            <Camera className="h-4 w-4 text-[#C87890]" />
            <span>{cameraActive ? "Stop Camera" : "Scan Camera"}</span>
          </button>
        </div>

        {cameraActive && (
          <div className="overflow-hidden rounded-md border border-[#72132F]/60 bg-black">
            <video
              ref={videoRef}
              playsInline
              muted
              className="h-56 w-full object-cover"
            />
          </div>
        )}

        {cameraError && (
          <p className="rounded border border-[#F7F3EE]/12 bg-[#0D090B] px-3 py-2 text-xs text-[#C9B9BE]">
            {cameraError}
          </p>
        )}

        <div>
          <label className="block text-[11px] font-semibold tracking-[0.14em] text-[#C9B9BE] uppercase">
            Optional Screening Gate Filter
          </label>
          <select
            value={expectedScreeningId}
            onChange={(e) => setExpectedScreeningId(e.target.value)}
            className="mt-1.5 w-full rounded-md border border-[#F7F3EE]/15 bg-[#0D090B] px-3 py-2.5 text-xs text-[#F7F3EE] focus:border-[#72132F] focus:outline-none"
          >
            <option value="">Any Active Screening</option>
            {screenings.map((s) => (
              <option key={s.id} value={s.id}>
                {s.movieTitle} · {s.screeningDate} {s.showtime} ({s.auditoriumName})
              </option>
            ))}
          </select>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            redeemCode(codeOrToken);
          }}
          className="space-y-3"
        >
          <label className="block text-[11px] font-semibold tracking-[0.14em] text-[#C9B9BE] uppercase">
            Ticket Code or QR Verification Token
          </label>
          <div className="flex flex-col gap-2.5 sm:flex-row">
            <input
              type="text"
              value={codeOrToken}
              onChange={(e) => setCodeOrToken(e.target.value)}
              placeholder="TCK-XXXXXX or verification token"
              className="flex-1 rounded-md border border-[#F7F3EE]/15 bg-[#0D090B] px-3.5 py-2.5 font-mono text-xs text-[#F7F3EE] placeholder:text-[#C9B9BE]/40 focus:border-[#72132F] focus:outline-none"
            />
            <button
              type="submit"
              disabled={submitting || !codeOrToken.trim()}
              className="inline-flex cursor-pointer items-center justify-center gap-2 rounded-md bg-[#72132F] px-5 py-2.5 text-xs font-semibold tracking-[0.14em] text-[#F7F3EE] uppercase hover:bg-[#8C193B] disabled:opacity-50"
            >
              <QrCode className="h-4 w-4" />
              <span>{submitting ? "Verifying..." : "Admit Ticket"}</span>
            </button>
          </div>
        </form>
      </div>

      {/* Verification Result */}
      <div className="rounded-lg border border-[#F7F3EE]/12 bg-[#120B0E] p-6">
        <p className="text-[11px] font-semibold tracking-[0.18em] text-[#C9B9BE] uppercase">
          Admission Result
        </p>

        {!result ? (
          <div className="mt-8 text-center text-xs text-[#C9B9BE]">
            Scan a digital cinema pass QR code or enter a ticket code to verify and redeem admission atomically.
          </div>
        ) : (
          <div className="mt-4 space-y-4">
            <div
              className={`flex items-start gap-3 rounded-md border p-4 ${
                result.status === "VALID_ADMITTED"
                  ? "border-emerald-700/60 bg-emerald-950/30"
                  : result.status === "ALREADY_CHECKED_IN" ||
                    result.status === "INCORRECT_SCREENING"
                  ? "border-amber-700/60 bg-amber-950/30"
                  : "border-[#72132F] bg-[#350B1B]/60"
              }`}
            >
              {result.status === "VALID_ADMITTED" ? (
                <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-400" />
              ) : result.status === "ALREADY_CHECKED_IN" ||
                result.status === "INCORRECT_SCREENING" ? (
                <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-amber-400" />
              ) : (
                <XCircle className="mt-0.5 h-5 w-5 shrink-0 text-[#C87890]" />
              )}
              <div>
                <p className="text-xs font-semibold tracking-[0.14em] text-[#F7F3EE] uppercase">
                  {result.status.replace(/_/g, " ")}
                </p>
                <p className="mt-1 text-sm text-[#F7F3EE]/90">{result.message}</p>
              </div>
            </div>

            {result.ticket && (
              <dl className="grid grid-cols-2 gap-3 rounded-md border border-[#F7F3EE]/10 bg-[#0D090B] p-4 text-xs">
                <div>
                  <dt className="text-[#C9B9BE]">Ticket</dt>
                  <dd className="mt-0.5 font-mono text-[#F7F3EE]">
                    {result.ticket.ticketCode}
                  </dd>
                </div>
                <div>
                  <dt className="text-[#C9B9BE]">Seat</dt>
                  <dd className="mt-0.5 font-mono text-[#C87890]">
                    {result.ticket.seatCode} · {result.ticket.category}
                  </dd>
                </div>
                <div>
                  <dt className="text-[#C9B9BE]">Movie</dt>
                  <dd className="mt-0.5 text-[#F7F3EE]">
                    {result.ticket.movieTitle}
                  </dd>
                </div>
                <div>
                  <dt className="text-[#C9B9BE]">Screening (IST)</dt>
                  <dd className="mt-0.5 text-[#F7F3EE]">
                    {result.ticket.screeningDate} · {result.ticket.showtime}
                  </dd>
                </div>
              </dl>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
