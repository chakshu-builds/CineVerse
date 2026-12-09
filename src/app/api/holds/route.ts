import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { acquireSeatHolds, BookingError } from "@/lib/server/bookingService";
import { checkDistributedRateLimit, readJsonWithLimit } from "@/lib/server/rateLimit";
import {
  attachSessionCookie,
  getOrCreateGuestSession,
  verifySameOrigin,
} from "@/lib/server/session";

const HoldSchema = z.object({
  screeningId: z.string().min(1).max(64),
  seatIds: z.array(z.string().min(1).max(64)).min(1).max(10),
});

export async function POST(req: NextRequest) {
  if (!verifySameOrigin(req)) {
    return NextResponse.json({ error: "Invalid origin." }, { status: 403 });
  }
  const rl = await checkDistributedRateLimit(req, "holds:post", 45, 60_000);
  if (!rl.allowed) {
    return NextResponse.json({ error: "Too many requests." }, { status: 429 });
  }

  try {
    const bodyResult = await readJsonWithLimit(req, 16_384);
    if (!bodyResult.ok) return bodyResult.response;
    const body = bodyResult.data;
    const parsed = HoldSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid seat hold request.", issues: parsed.error.issues },
        { status: 400 }
      );
    }

    const { session, rawToken, isNew } = await getOrCreateGuestSession(req);
    const result = await acquireSeatHolds({
      screeningId: parsed.data.screeningId,
      seatIds: parsed.data.seatIds,
      guestSessionId: session.id,
    });

    const res = NextResponse.json(result, { status: 200 });
    if (isNew) {
      attachSessionCookie(res, rawToken);
    }
    return res;
  } catch (err) {
    if (err instanceof BookingError) {
      return NextResponse.json(
        { error: err.message, code: err.code, ...(err.details ?? {}) },
        { status: err.status }
      );
    }
    return NextResponse.json(
      { error: "Unable to acquire seat hold." },
      { status: 500 }
    );
  }
}
