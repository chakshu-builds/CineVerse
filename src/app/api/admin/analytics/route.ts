import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/server/prisma";
import { requireAdminPermission } from "@/lib/server/rbac";

export async function GET(req: NextRequest) {
  const auth = await requireAdminPermission(req, "ANALYTICS_EXPORT");
  if (!auth.ok) return auth.response;

  const [bookings, items, tickets, screenings] = await Promise.all([
    prisma.booking.findMany({
      include: {
        screening: {
          include: {
            movie: { select: { title: true } },
            auditorium: { select: { name: true } },
          },
        },
      },
      orderBy: { createdAt: "asc" },
    }),
    prisma.bookingItem.groupBy({
      by: ["category"],
      _count: { _all: true },
      _sum: { pricePaise: true },
    }),
    prisma.ticket.groupBy({
      by: ["status"],
      _count: { _all: true },
    }),
    prisma.screening.findMany({
      include: {
        movie: { select: { title: true } },
        auditorium: { select: { name: true } },
        screeningSeats: { select: { status: true } },
      },
      orderBy: [{ screeningDate: "asc" }, { showtime: "asc" }],
      take: 30,
    }),
  ]);

  const confirmed = bookings.filter((b) => b.status === "CONFIRMED");
  const cancelled = bookings.filter((b) => b.status === "CANCELLED");

  const byDateMap = new Map<string, { date: string; confirmed: number; cancelled: number; demoValuePaise: number }>();
  const byMovieMap = new Map<string, { movieTitle: string; bookings: number; seats: number; demoValuePaise: number }>();

  for (const b of bookings) {
    const day = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Kolkata",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(b.createdAt);
    const dPrev = byDateMap.get(day) ?? { date: day, confirmed: 0, cancelled: 0, demoValuePaise: 0 };
    if (b.status === "CONFIRMED") {
      dPrev.confirmed += 1;
      dPrev.demoValuePaise += b.totalPaise;
    } else {
      dPrev.cancelled += 1;
    }
    byDateMap.set(day, dPrev);

    if (b.status === "CONFIRMED") {
      const mTitle = b.screening.movie.title;
      const mPrev = byMovieMap.get(mTitle) ?? { movieTitle: mTitle, bookings: 0, seats: 0, demoValuePaise: 0 };
      mPrev.bookings += 1;
      mPrev.seats += b.guestCount;
      mPrev.demoValuePaise += b.totalPaise;
      byMovieMap.set(mTitle, mPrev);
    }
  }

  return NextResponse.json({
    summary: {
      confirmedCount: confirmed.length,
      cancelledCount: cancelled.length,
      demoBookingValuePaise: confirmed.reduce((s, b) => s + b.totalPaise, 0),
    },
    byDate: Array.from(byDateMap.values()),
    byMovie: Array.from(byMovieMap.values()),
    byCategory: items.map((i) => ({
      category: i.category,
      seats: i._count._all,
      demoValuePaise: i._sum.pricePaise ?? 0,
    })),
    ticketStats: tickets.map((t) => ({
      status: t.status,
      count: t._count._all,
    })),
    occupancyByScreening: screenings.map((s) => {
      const total = s.screeningSeats.length;
      const booked = s.screeningSeats.filter((ss) => ss.status === "BOOKED").length;
      return {
        screeningId: s.id,
        movieTitle: s.movie.title,
        auditoriumName: s.auditorium.name,
        screeningDate: s.screeningDate,
        showtime: s.showtime,
        booked,
        total,
        occupancyPercent: total > 0 ? Math.round((booked / total) * 1000) / 10 : 0,
      };
    }),
  });
}
