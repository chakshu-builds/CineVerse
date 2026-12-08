import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/server/prisma";
import {
  getClientIp,
  recordAdminAudit,
  requireAdminPermission,
} from "@/lib/server/rbac";
import { verifySameOrigin } from "@/lib/server/session";

const RedeemSchema = z.object({
  codeOrToken: z.string().trim().min(4).max(512),
  expectedScreeningId: z.string().trim().min(1).max(64).optional(),
});

function extractVerificationKey(rawInput: string): string {
  const trimmed = rawInput.trim();
  // Support full QR verification URLs (?token=...) as well as raw opaque tokens or TCK-XXXXXX codes
  if (trimmed.includes("token=")) {
    try {
      const u = new URL(trimmed);
      const token = u.searchParams.get("token");
      if (token) return token.trim();
    } catch {
      const m = trimmed.match(/token=([^&\s]+)/);
      if (m?.[1]) return m[1].trim();
    }
  }
  return trimmed;
}

export async function POST(req: NextRequest) {
  if (!verifySameOrigin(req)) {
    return NextResponse.json({ error: "Invalid origin." }, { status: 403 });
  }
  const auth = await requireAdminPermission(req, "TICKET_SCAN");
  if (!auth.ok) return auth.response;

  try {
    const body = await req.json();
    const parsed = RedeemSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { status: "INVALID", message: "Invalid ticket code or QR payload." },
        { status: 400 }
      );
    }

    const key = extractVerificationKey(parsed.data.codeOrToken);
    const ticket = await prisma.ticket.findFirst({
      where: {
        OR: [{ verificationToken: key }, { ticketCode: key.toUpperCase() }],
      },
      include: {
        booking: {
          include: {
            screening: {
              include: {
                movie: { select: { title: true } },
                auditorium: { select: { name: true } },
              },
            },
          },
        },
      },
    });

    if (!ticket) {
      return NextResponse.json(
        { status: "INVALID", message: "Ticket not found or unrecognized." },
        { status: 404 }
      );
    }

    const screening = ticket.booking.screening;

    if (
      parsed.data.expectedScreeningId &&
      screening.id !== parsed.data.expectedScreeningId
    ) {
      return NextResponse.json(
        {
          status: "INCORRECT_SCREENING",
          message: `Ticket belongs to ${screening.movie.title} (${screening.screeningDate} ${screening.showtime}), not the selected screening.`,
          ticket: {
            ticketCode: ticket.ticketCode,
            seatCode: ticket.seatCode,
            category: ticket.category,
            movieTitle: screening.movie.title,
            screeningDate: screening.screeningDate,
            showtime: screening.showtime,
            auditoriumName: screening.auditorium.name,
          },
        },
        { status: 409 }
      );
    }

    if (
      ticket.status === "CANCELLED" ||
      ticket.booking.status === "CANCELLED"
    ) {
      return NextResponse.json(
        {
          status: "CANCELLED",
          message: "This reservation was cancelled and the ticket is invalid.",
          ticket: {
            ticketCode: ticket.ticketCode,
            seatCode: ticket.seatCode,
            category: ticket.category,
            movieTitle: screening.movie.title,
            screeningDate: screening.screeningDate,
            showtime: screening.showtime,
            auditoriumName: screening.auditorium.name,
          },
        },
        { status: 409 }
      );
    }

    const now = new Date();
    const claimed = await prisma.ticket.updateMany({
      where: {
        id: ticket.id,
        status: "VALID",
        checkedInAt: null,
      },
      data: {
        status: "CHECKED_IN",
        checkedInAt: now,
        checkedInByUserId: auth.user.id,
      },
    });

    if (claimed.count === 0) {
      return NextResponse.json(
        {
          status: "ALREADY_CHECKED_IN",
          message: `Ticket already checked in at ${ticket.checkedInAt?.toISOString() ?? "earlier"}.`,
          ticket: {
            ticketCode: ticket.ticketCode,
            seatCode: ticket.seatCode,
            category: ticket.category,
            movieTitle: screening.movie.title,
            screeningDate: screening.screeningDate,
            showtime: screening.showtime,
            auditoriumName: screening.auditorium.name,
            checkedInAt: ticket.checkedInAt?.toISOString() ?? null,
          },
        },
        { status: 409 }
      );
    }

    await recordAdminAudit({
      eventType: "TICKET_REDEEMED",
      actorUserId: auth.user.id,
      actorRole: auth.user.role,
      targetType: "Ticket",
      targetId: ticket.ticketCode,
      ipAddress: getClientIp(req),
      bookingId: ticket.bookingId,
      screeningId: screening.id,
      metadata: {
        seatCode: ticket.seatCode,
        checkedInAt: now.toISOString(),
      },
    });

    return NextResponse.json({
      status: "VALID_ADMITTED",
      message: "Valid demo pass — guest admitted.",
      ticket: {
        ticketCode: ticket.ticketCode,
        bookingRef: ticket.booking.bookingRef,
        seatCode: ticket.seatCode,
        category: ticket.category,
        movieTitle: screening.movie.title,
        screeningDate: screening.screeningDate,
        showtime: screening.showtime,
        auditoriumName: screening.auditorium.name,
        checkedInAt: now.toISOString(),
      },
    });
  } catch {
    return NextResponse.json(
      { status: "INVALID", message: "Unable to verify ticket." },
      { status: 500 }
    );
  }
}
