import { NextRequest, NextResponse } from "next/server";
import { resolveUserSession } from "@/lib/server/auth";
import { prisma } from "@/lib/server/prisma";

function isUpcomingScreening(screeningDate: string, showtime: string): boolean {
  // Screening date YYYY-MM-DD, showtime HH:mm
  const dt = new Date(`${screeningDate}T${showtime}:00`);
  if (Number.isNaN(dt.getTime())) return true;
  return dt.getTime() >= Date.now() - 2 * 60 * 60 * 1000;
}

export async function GET(req: NextRequest) {
  const resolved = await resolveUserSession(req);
  if (!resolved) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  const [bookings, watchlist, notificationPref, activeSessionsCount] =
    await Promise.all([
      prisma.booking.findMany({
        where: { userId: resolved.user.id },
        include: {
          screening: {
            include: {
              movie: true,
              auditorium: true,
            },
          },
          items: true,
          tickets: true,
        },
        orderBy: { createdAt: "desc" },
      }),
      prisma.watchlistItem.findMany({
        where: { userId: resolved.user.id },
        include: {
          movie: {
            select: {
              id: true,
              slug: true,
              title: true,
              tagline: true,
              genre: true,
              availability: true,
              backdropSrc: true,
              cardSrc: true,
              languages: true,
            },
          },
        },
        orderBy: { createdAt: "desc" },
      }),
      prisma.notificationPreference.findUnique({
        where: { userId: resolved.user.id },
        select: {
          emailOptIn: true,
          upcomingReleases: true,
          bookingUpdates: true,
          updatedAt: true,
        },
      }),
      prisma.userSession.count({
        where: {
          userId: resolved.user.id,
          expiresAt: { gt: new Date() },
        },
      }),
    ]);

  const mappedBookings = bookings.map((b) => ({
    bookingRef: b.bookingRef,
    movieId: b.screening.movieId,
    movieTitle: b.screening.movie.title,
    backdropSrc: b.screening.movie.backdropSrc,
    cardSrc: b.screening.movie.cardSrc,
    auditoriumName: b.screening.auditorium.name,
    screeningDate: b.screening.screeningDate,
    showtime: b.screening.showtime,
    language: b.screening.language,
    guestCount: b.guestCount,
    subtotalPaise: b.subtotalPaise,
    feePaise: b.feePaise,
    totalPaise: b.totalPaise,
    status: b.status,
    isDemo: b.isDemo,
    confirmedAt: b.confirmedAt.toISOString(),
    items: b.items.map((i) => ({
      id: i.id,
      seatId: i.seatId,
      seatCode: i.seatCode,
      category: i.category,
      pricePaise: i.pricePaise,
    })),
    ticketCount: b.tickets.length,
    isUpcoming: isUpcomingScreening(
      b.screening.screeningDate,
      b.screening.showtime
    ),
  }));

  return NextResponse.json({
    user: {
      id: resolved.user.id,
      name: resolved.user.name,
      email: resolved.user.email,
      emailVerified: resolved.user.emailVerified,
      phone: resolved.user.phone,
      hasGoogleOAuth: Boolean(resolved.user.googleId),
      createdAt: resolved.user.createdAt.toISOString(),
    },
    upcomingBookings: mappedBookings.filter((b) => b.isUpcoming),
    pastBookings: mappedBookings.filter((b) => !b.isUpcoming),
    watchlist: watchlist.map((w) => ({
      id: w.id,
      movieId: w.movieId,
      notifyMe: w.notifyMe,
      createdAt: w.createdAt.toISOString(),
      movie: w.movie,
    })),
    notificationPref: notificationPref ?? {
      emailOptIn: false,
      upcomingReleases: true,
      bookingUpdates: true,
    },
    activeSessionsCount,
  });
}
