import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/server/prisma";
import { requireAdminPermission } from "@/lib/server/rbac";

function getKolkataDateStr(d = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(d);
}

export async function GET(req: NextRequest) {
  const auth = await requireAdminPermission(req, "ADMIN_DASHBOARD_VIEW");
  if (!auth.ok) return auth.response;

  const fromParam = req.nextUrl.searchParams.get("from");
  const toParam = req.nextUrl.searchParams.get("to");

  const bookingWhere: {
    createdAt?: { gte?: Date; lte?: Date };
  } = {};
  if (fromParam || toParam) {
    bookingWhere.createdAt = {};
    if (fromParam) {
      const fromDate = new Date(`${fromParam}T00:00:00+05:30`);
      if (!Number.isNaN(fromDate.getTime())) bookingWhere.createdAt.gte = fromDate;
    }
    if (toParam) {
      const toDate = new Date(`${toParam}T23:59:59+05:30`);
      if (!Number.isNaN(toDate.getTime())) bookingWhere.createdAt.lte = toDate;
    }
  }

  const todayKolkata = getKolkataDateStr();

  const [bookings, screenings, seatCounts] = await Promise.all([
    prisma.booking.findMany({
      where: bookingWhere,
      include: {
        screening: {
          include: {
            movie: { select: { id: true, title: true } },
            auditorium: { select: { name: true } },
          },
        },
        items: { select: { seatCode: true, category: true } },
      },
      orderBy: { createdAt: "desc" },
    }),
    prisma.screening.findMany({
      where: {
        status: "ACTIVE",
        screeningDate: { gte: todayKolkata },
      },
      select: { id: true },
    }),
    prisma.screeningSeat.groupBy({
      by: ["status"],
      _count: { _all: true },
    }),
  ]);

  const confirmedBookings = bookings.filter((b) => b.status === "CONFIRMED");
  const cancelledBookings = bookings.filter((b) => b.status === "CANCELLED");
  const todaysBookings = confirmedBookings.filter(
    (b) => getKolkataDateStr(b.createdAt) === todayKolkata
  );

  const demoBookingValuePaise = confirmedBookings.reduce(
    (sum, b) => sum + b.totalPaise,
    0
  );

  const seatMap: Record<string, number> = {
    AVAILABLE: 0,
    HELD: 0,
    BOOKED: 0,
    BLOCKED: 0,
  };
  for (const row of seatCounts) {
    seatMap[row.status] = row._count._all;
  }
  const totalSeatInventory =
    seatMap.AVAILABLE + seatMap.HELD + seatMap.BOOKED + seatMap.BLOCKED;
  const occupancyPct =
    totalSeatInventory > 0
      ? Math.round((seatMap.BOOKED / totalSeatInventory) * 1000) / 10
      : 0;

  // Movie popularity
  const moviePopMap = new Map<
    string,
    { movieId: string; title: string; reservations: number; seats: number; demoValuePaise: number }
  >();
  for (const b of confirmedBookings) {
    const key = b.screening.movie.id;
    const prev = moviePopMap.get(key) ?? {
      movieId: key,
      title: b.screening.movie.title,
      reservations: 0,
      seats: 0,
      demoValuePaise: 0,
    };
    prev.reservations += 1;
    prev.seats += b.guestCount;
    prev.demoValuePaise += b.totalPaise;
    moviePopMap.set(key, prev);
  }

  // Daily trend (Asia/Kolkata)
  const dailyMap = new Map<string, { date: string; reservations: number; demoValuePaise: number }>();
  for (const b of confirmedBookings) {
    const day = getKolkataDateStr(b.createdAt);
    const prev = dailyMap.get(day) ?? { date: day, reservations: 0, demoValuePaise: 0 };
    prev.reservations += 1;
    prev.demoValuePaise += b.totalPaise;
    dailyMap.set(day, prev);
  }

  return NextResponse.json({
    timezone: "Asia/Kolkata",
    todayKolkata,
    metrics: {
      totalReservations: confirmedBookings.length,
      cancelledReservations: cancelledBookings.length,
      todaysReservations: todaysBookings.length,
      upcomingScreenings: screenings.length,
      availableSeats: seatMap.AVAILABLE,
      heldSeats: seatMap.HELD,
      bookedSeats: seatMap.BOOKED,
      blockedSeats: seatMap.BLOCKED,
      occupancyPercent: occupancyPct,
      demoBookingValuePaise,
      realRevenuePaise: 0, // Explicitly 0 — demo reservations only
    },
    moviePopularity: Array.from(moviePopMap.values()).sort(
      (a, b) => b.reservations - a.reservations
    ),
    dailyActivity: Array.from(dailyMap.values()).sort((a, b) =>
      a.date.localeCompare(b.date)
    ),
    recentActivity: bookings.slice(0, 8).map((b) => ({
      bookingRef: b.bookingRef,
      movieTitle: b.screening.movie.title,
      auditoriumName: b.screening.auditorium.name,
      screeningDate: b.screening.screeningDate,
      showtime: b.screening.showtime,
      status: b.status,
      guestCount: b.guestCount,
      totalPaise: b.totalPaise,
      seats: b.items.map((i) => i.seatCode),
      createdAt: b.createdAt.toISOString(),
    })),
  });
}
