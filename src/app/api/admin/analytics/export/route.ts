import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/server/prisma";
import {
  getClientIp,
  recordAdminAudit,
  requireAdminPermission,
  sanitizeCsvCell,
} from "@/lib/server/rbac";

export async function GET(req: NextRequest) {
  const auth = await requireAdminPermission(req, "ANALYTICS_EXPORT");
  if (!auth.ok) return auth.response;

  const bookings = await prisma.booking.findMany({
    include: {
      screening: {
        include: {
          movie: { select: { title: true } },
          auditorium: { select: { name: true } },
        },
      },
      items: { select: { seatCode: true } },
    },
    orderBy: { createdAt: "desc" },
    take: 500,
  });

  const headers = [
    "Booking Ref",
    "Movie",
    "Auditorium",
    "Date",
    "Showtime",
    "Language",
    "Customer Name",
    "Customer Email",
    "Seats",
    "Status",
    "Demo Total (INR)",
    "Created At",
  ];

  const rows = bookings.map((b) => [
    sanitizeCsvCell(b.bookingRef),
    sanitizeCsvCell(b.screening.movie.title),
    sanitizeCsvCell(b.screening.auditorium.name),
    sanitizeCsvCell(b.screening.screeningDate),
    sanitizeCsvCell(b.screening.showtime),
    sanitizeCsvCell(b.screening.language),
    sanitizeCsvCell(b.customerName),
    sanitizeCsvCell(b.customerEmail),
    sanitizeCsvCell(b.items.map((i) => i.seatCode).join(" | ")),
    sanitizeCsvCell(`${b.status} (DEMO)`),
    sanitizeCsvCell((b.totalPaise / 100).toFixed(2)),
    sanitizeCsvCell(b.createdAt.toISOString()),
  ]);

  const csv = [headers.map((h) => sanitizeCsvCell(h)).join(","), ...rows.map((r) => r.join(","))].join("\n");

  await recordAdminAudit({
    eventType: "ANALYTICS_CSV_EXPORTED",
    actorUserId: auth.user.id,
    actorRole: auth.user.role,
    targetType: "BookingExport",
    ipAddress: getClientIp(req),
    metadata: { rowCount: bookings.length },
  });

  return new NextResponse(csv, {
    status: 200,
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="cineverse-demo-reservations.csv"',
      "Cache-Control": "no-store",
    },
  });
}
