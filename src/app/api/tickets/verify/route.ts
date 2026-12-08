import { NextRequest, NextResponse } from "next/server";
import { verifyTicketByToken } from "@/lib/server/bookingService";
import { checkRateLimit } from "@/lib/server/rateLimit";

export async function GET(req: NextRequest) {
  const rl = checkRateLimit(req, "tickets:verify", 90, 60_000);
  if (!rl.allowed) {
    return NextResponse.json({ error: "Too many requests." }, { status: 429 });
  }

  const token = req.nextUrl.searchParams.get("token")?.trim();
  if (!token || token.length < 32) {
    return NextResponse.json(
      { valid: false, error: "Invalid verification token." },
      { status: 400 }
    );
  }

  const result = await verifyTicketByToken(token);
  if (!result.valid) {
    return NextResponse.json({ valid: false }, { status: 404 });
  }
  return NextResponse.json(result);
}
