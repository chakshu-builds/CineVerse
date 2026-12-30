import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { sendTicketViaGmail } from "@/lib/server/ticketEmail";

export const runtime = "nodejs";

const RequestSchema = z.object({
  bookingRef: z.string().min(3).max(80),
  movieTitle: z.string().min(1).max(200),
  auditoriumName: z.string().min(1).max(160),
  city: z.string().min(1).max(100),
  screeningDate: z.string().min(4).max(40),
  showtime: z.string().min(3).max(20),
  language: z.string().min(1).max(60),
  format: z.string().min(1).max(80),
  seatCodes: z.array(z.string().min(1).max(20)).min(1).max(30),
  totalPaise: z.number().nonnegative().transform((v) => Math.round(v)),
  customerName: z.string().min(1).max(150),
  customerEmail: z.string().email().max(200),
  posterSrc: z.string().max(500).nullish().transform((v) => v ?? ""),
  resend: z.boolean().optional().default(false),
});

const rateWindow = new Map<string, number[]>();
const sentRefs = new Map<string, number>();
const sending = new Map<string, Promise<void>>();

const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX = 5;
const RESEND_COOLDOWN_MS = 15_000;

function checkRateLimit(key: string): boolean {
  const now = Date.now();
  const timestamps = (rateWindow.get(key) ?? []).filter(
    (t) => now - t < RATE_LIMIT_WINDOW_MS
  );
  if (timestamps.length >= RATE_LIMIT_MAX) {
    rateWindow.set(key, timestamps);
    return false;
  }
  timestamps.push(now);
  rateWindow.set(key, timestamps);
  return true;
}

export async function POST(req: NextRequest) {
  try {
    const gmailUser = (process.env.GMAIL_USER ?? "").trim();
    const gmailPass = (process.env.GMAIL_APP_PASSWORD ?? "").replace(/\s+/g, "");
    if (!gmailUser || !gmailPass) {
      console.error("[send-ticket] Missing Gmail SMTP environment variables.");
      return NextResponse.json(
        { ok: false, error: "Email delivery is not configured." },
        { status: 503 }
      );
    }

    const body = await req.json().catch(() => null);
    const parsed = RequestSchema.safeParse(body);
    if (!parsed.success) {
      console.error(
        "[send-ticket] Validation error:",
        parsed.error.issues.map((i) => i.path.join(".")).join(", ")
      );
      return NextResponse.json(
        { ok: false, error: "Invalid booking ticket payload." },
        { status: 400 }
      );
    }

    const data = parsed.data;
    const ip =
      req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
    if (!checkRateLimit(`${ip}:${data.customerEmail.toLowerCase()}`)) {
      return NextResponse.json(
        { ok: false, error: "Too many email requests. Please wait a minute." },
        { status: 429 }
      );
    }

    const key = JSON.stringify([data.bookingRef, data.customerEmail.toLowerCase()]);
    const inFlight = sending.get(key);
    if (inFlight) {
      await inFlight;
      return NextResponse.json({ ok: true, accepted: true, deduplicated: true });
    }

    const lastSentAt = sentRefs.get(key);
    if (lastSentAt) {
      if (!data.resend) {
        return NextResponse.json({ ok: true, accepted: true, deduplicated: true });
      }
      if (Date.now() - lastSentAt < RESEND_COOLDOWN_MS) {
        return NextResponse.json(
          { ok: false, error: "Please wait a few seconds before resending." },
          { status: 429 }
        );
      }
    }

    const task = sendTicketViaGmail(data, gmailUser, gmailPass);
    sending.set(key, task);
    try {
      await task;
    } finally {
      sending.delete(key);
    }

    sentRefs.set(key, Date.now());
    return NextResponse.json({ ok: true, accepted: true });
  } catch (err) {
    const e = err as { code?: string; responseCode?: number; command?: string };
    console.error(
      `[send-ticket] Delivery failed: code=${e?.code ?? "UNKNOWN"} responseCode=${e?.responseCode ?? "N/A"} command=${e?.command ?? "N/A"}`
    );
    return NextResponse.json(
      { ok: false, error: "Unable to send confirmation email right now." },
      { status: 500 }
    );
  }
}
