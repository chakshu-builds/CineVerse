import { NextRequest, NextResponse } from "next/server";
import { BookingError, getScreeningAvailability } from "@/lib/server/bookingService";
import { checkRateLimit } from "@/lib/server/rateLimit";
import { attachSessionCookie, getOrCreateGuestSession } from "@/lib/server/session";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ screeningId: string }> }
) {
  const rl = checkRateLimit(req, "screening-seats:get", 120, 60_000);
  if (!rl.allowed) {
    return NextResponse.json({ error: "Too many requests." }, { status: 429 });
  }

  try {
    const { screeningId } = await context.params;
    const { session, rawToken, isNew } = await getOrCreateGuestSession(req);
    const data = await getScreeningAvailability(screeningId, session.id);
    const res = NextResponse.json(data, { headers: { "Cache-Control": "private, no-store" } });
    if (isNew) {
      attachSessionCookie(res, rawToken);
    }
    return res;
  } catch (err) {
    if (err instanceof BookingError) {
      return NextResponse.json(
        { error: err.message, code: err.code },
        { status: err.status }
      );
    }
    return NextResponse.json(
      { error: "Unable to load seat availability." },
      { status: 500 }
    );
  }
}
