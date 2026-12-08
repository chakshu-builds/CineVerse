import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { BookingError, releaseSeatHolds } from "@/lib/server/bookingService";
import { checkRateLimit } from "@/lib/server/rateLimit";
import { resolveGuestSession, verifySameOrigin } from "@/lib/server/session";

const ReleaseSchema = z.object({
  screeningId: z.string().min(1).max(64),
  seatIds: z.array(z.string().min(1).max(64)).min(1).max(10),
});

export async function POST(req: NextRequest) {
  if (!verifySameOrigin(req)) {
    return NextResponse.json({ error: "Invalid origin." }, { status: 403 });
  }
  const rl = checkRateLimit(req, "holds:release", 45, 60_000);
  if (!rl.allowed) {
    return NextResponse.json({ error: "Too many requests." }, { status: 429 });
  }

  try {
    const resolved = await resolveGuestSession(req);
    if (!resolved) {
      return NextResponse.json(
        { error: "Valid session required to release seat holds." },
        { status: 401 }
      );
    }

    const body = await req.json();
    const parsed = ReleaseSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid release request." },
        { status: 400 }
      );
    }

    const result = await releaseSeatHolds({
      screeningId: parsed.data.screeningId,
      seatIds: parsed.data.seatIds,
      guestSessionId: resolved.session.id,
    });
    return NextResponse.json(result);
  } catch (err) {
    if (err instanceof BookingError) {
      return NextResponse.json(
        { error: err.message, code: err.code },
        { status: err.status }
      );
    }
    return NextResponse.json(
      { error: "Unable to release seat holds." },
      { status: 500 }
    );
  }
}
