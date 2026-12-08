import { NextRequest, NextResponse } from "next/server";
import { BookingStatus } from "@prisma/client";
import { prisma } from "@/lib/server/prisma";
import { hasPermission, requireAdminPermission } from "@/lib/server/rbac";

export async function GET(req: NextRequest) {
  const auth = await requireAdminPermission(req, "RESERVATION_VIEW");
  if (!auth.ok) return auth.response;

  const q = req.nextUrl.searchParams.get("q")?.trim();
  const status = req.nextUrl.searchParams.get("status")?.trim();
  const movieId = req.nextUrl.searchParams.get("movieId")?.trim();

  const canSeeFullCustomer = hasPermission(auth.user.role, "CUSTOMER_SUSPEND");

  const bookings = await prisma.booking.findMany({
    where: {
      ...(status === "CONFIRMED" || status === "CANCELLED"
        ? { status: status as BookingStatus }
        : {}),
      ...(movieId ? { screening: { movieId } } : {}),
      ...(q
        ? {
            OR: [
              { bookingRef: { contains: q, mode: "insensitive" } },
              { customerName: { contains: q, mode: "insensitive" } },
              { customerEmail: { contains: q, mode: "insensitive" } },
            ],
          }
        : {}),
    },
    include: {
      screening: {
        include: {
          movie: { select: { id: true, title: true } },
          auditorium: { select: { name: true } },
        },
      },
      items: { select: { seatCode: true, category: true } },
      tickets: {
        select: {
          ticketCode: true,
          seatCode: true,
          status: true,
          checkedInAt: true,
        },
      },
    },
    orderBy: { createdAt: "desc" },
    take: 100,
  });

  return NextResponse.json({
    reservations: bookings.map((b) => ({
      bookingRef: b.bookingRef,
      movieId: b.screening.movie.id,
      movieTitle: b.screening.movie.title,
      auditoriumName: b.screening.auditorium.name,
      screeningDate: b.screening.screeningDate,
      showtime: b.screening.showtime,
      language: b.screening.language,
      customerName: b.customerName,
      customerEmail: canSeeFullCustomer
        ? b.customerEmail
        : b.customerEmail.replace(/(^.).+(@.+)/, "$1***$2"),
      customerPhone: canSeeFullCustomer ? b.customerPhone : null,
      guestCount: b.guestCount,
      totalPaise: b.totalPaise,
      status: b.status,
      isDemo: b.isDemo,
      createdAt: b.createdAt.toISOString(),
      seats: b.items.map((i) => `${i.seatCode} (${i.category})`),
      tickets: b.tickets,
    })),
  });
}
