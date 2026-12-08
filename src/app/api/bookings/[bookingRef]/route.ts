import { NextRequest, NextResponse } from "next/server";
import QRCode from "qrcode";
import { prisma } from "@/lib/server/prisma";
import { checkRateLimit } from "@/lib/server/rateLimit";
import { resolveUserSession } from "@/lib/server/auth";
import { hashToken, resolveGuestSession } from "@/lib/server/session";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ bookingRef: string }> }
) {
  const rl = checkRateLimit(req, "bookings:get-one", 60, 60_000);
  if (!rl.allowed) {
    return NextResponse.json({ error: "Too many requests." }, { status: 429 });
  }

  const { bookingRef } = await context.params;
  const [resolved, resolvedUser] = await Promise.all([
    resolveGuestSession(req),
    resolveUserSession(req),
  ]);
  const accessToken =
    req.headers.get("x-booking-access-token") ??
    req.nextUrl.searchParams.get("accessToken");

  if (!resolved && !resolvedUser && !accessToken) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  const booking = await prisma.booking.findUnique({
    where: { bookingRef },
    include: {
      screening: { include: { movie: true, auditorium: true } },
      items: true,
      tickets: true,
    },
  });

  if (!booking) {
    return NextResponse.json({ error: "Booking not found." }, { status: 404 });
  }

  const ownsBySession = Boolean(resolved && booking.guestSessionId === resolved.session.id);
  const ownsByUser = Boolean(resolvedUser && booking.userId === resolvedUser.user.id);
  const ownsByAccessToken = Boolean(
    accessToken && hashToken(accessToken) === booking.accessTokenHash
  );

  if (!ownsBySession && !ownsByUser && !ownsByAccessToken) {
    return NextResponse.json({ error: "Forbidden." }, { status: 403 });
  }

  const origin = req.nextUrl.origin;
  const ticketsWithQr = await Promise.all(
    booking.tickets.map(async (t) => {
      const verifyUrl = `${origin}/api/tickets/verify?token=${t.verificationToken}`;
      const qrDataUrl = await QRCode.toDataURL(verifyUrl, {
        width: 240,
        margin: 1,
        color: { dark: "#0D090B", light: "#F7F3EE" },
      });
      return {
        id: t.id,
        ticketCode: t.ticketCode,
        verificationToken: t.verificationToken,
        seatCode: t.seatCode,
        category: t.category,
        qrDataUrl,
      };
    })
  );

  return NextResponse.json({
    booking: {
      bookingRef: booking.bookingRef,
      movieId: booking.screening.movieId,
      movieTitle: booking.screening.movie.title,
      auditoriumName: booking.screening.auditorium.name,
      screeningDate: booking.screening.screeningDate,
      showtime: booking.screening.showtime,
      language: booking.screening.language,
      customerName: booking.customerName,
      customerEmail: booking.customerEmail,
      guestCount: booking.guestCount,
      subtotalPaise: booking.subtotalPaise,
      feePaise: booking.feePaise,
      totalPaise: booking.totalPaise,
      status: booking.status,
      isDemo: booking.isDemo,
      confirmedAt: booking.confirmedAt.toISOString(),
      items: booking.items,
      tickets: ticketsWithQr,
    },
  });
}
