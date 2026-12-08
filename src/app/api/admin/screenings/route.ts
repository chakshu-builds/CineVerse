import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/server/prisma";
import {
  getClientIp,
  recordAdminAudit,
  requireAdminPermission,
} from "@/lib/server/rbac";
import { verifySameOrigin } from "@/lib/server/session";

const DEFAULT_PRICING_PAISE = {
  CLASSIC: 24900,
  PRIME: 39900,
  BALCONY: 49900,
  ROYAL_RECLINER: 59900,
  ROYAL_SOFA: 79900,
  VIP_LOUNGE: 99900,
};

function toMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
}

const CreateScreeningSchema = z.object({
  movieId: z.string().trim().min(1).max(64),
  auditoriumId: z.string().trim().min(1).max(64),
  screeningDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD"),
  showtime: z.string().regex(/^\d{2}:\d{2}$/, "Use HH:mm"),
  endTime: z.string().regex(/^\d{2}:\d{2}$/, "Use HH:mm"),
  language: z.string().trim().min(1).max(40),
  format: z.string().trim().min(2).max(40).default("IMAX / Laser"),
  pricingPaise: z
    .object({
      CLASSIC: z.number().int().min(5000).max(500000),
      PRIME: z.number().int().min(5000).max(500000),
      BALCONY: z.number().int().min(5000).max(500000),
      ROYAL_RECLINER: z.number().int().min(5000).max(500000),
      ROYAL_SOFA: z.number().int().min(5000).max(500000),
      VIP_LOUNGE: z.number().int().min(5000).max(500000),
    })
    .optional(),
});

const PatchScreeningSchema = z.object({
  id: z.string().trim().min(1).max(64),
  status: z.enum(["ACTIVE", "CANCELLED"]).optional(),
  showtime: z.string().regex(/^\d{2}:\d{2}$/).optional(),
  endTime: z.string().regex(/^\d{2}:\d{2}$/).optional(),
  format: z.string().trim().min(2).max(40).optional(),
});

export async function GET(req: NextRequest) {
  const auth = await requireAdminPermission(req, "ADMIN_DASHBOARD_VIEW");
  if (!auth.ok) return auth.response;

  const [screenings, auditoriums, movies] = await Promise.all([
    prisma.screening.findMany({
      include: {
        movie: { select: { id: true, title: true } },
        auditorium: { select: { id: true, name: true, chain: true, totalSeats: true } },
        _count: { select: { bookings: true } },
        screeningSeats: {
          select: { status: true },
        },
      },
      orderBy: [{ screeningDate: "asc" }, { showtime: "asc" }],
      take: 100,
    }),
    prisma.auditorium.findMany({ orderBy: { name: "asc" } }),
    prisma.movie.findMany({
      select: { id: true, title: true, languages: true, isActive: true },
      orderBy: { displayOrder: "asc" },
    }),
  ]);

  return NextResponse.json({
    screenings: screenings.map((s) => {
      const booked = s.screeningSeats.filter((ss) => ss.status === "BOOKED").length;
      const blocked = s.screeningSeats.filter((ss) => ss.status === "BLOCKED").length;
      const held = s.screeningSeats.filter((ss) => ss.status === "HELD").length;
      return {
        id: s.id,
        movieId: s.movieId,
        movieTitle: s.movie.title,
        auditoriumId: s.auditoriumId,
        auditoriumName: s.auditorium.name,
        chain: s.auditorium.chain,
        screeningDate: s.screeningDate,
        showtime: s.showtime,
        endTime: s.endTime,
        language: s.language,
        format: s.format,
        status: s.status,
        isDemo: s.isDemo,
        pricingPaiseJson: s.pricingPaiseJson,
        bookingCount: s._count.bookings,
        bookedSeats: booked,
        heldSeats: held,
        blockedSeats: blocked,
        totalSeats: s.screeningSeats.length,
      };
    }),
    auditoriums,
    movies,
  });
}

export async function POST(req: NextRequest) {
  if (!verifySameOrigin(req)) {
    return NextResponse.json({ error: "Invalid origin." }, { status: 403 });
  }
  const auth = await requireAdminPermission(req, "SCREENING_MANAGE");
  if (!auth.ok) return auth.response;

  try {
    const body = await req.json();
    const parsed = CreateScreeningSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid screening." },
        { status: 400 }
      );
    }

    const startMin = toMinutes(parsed.data.showtime);
    const endMin = toMinutes(parsed.data.endTime);
    if (endMin <= startMin) {
      return NextResponse.json(
        { error: "End time must be after start time." },
        { status: 400 }
      );
    }

    // Overlap check in the same auditorium & date for ACTIVE screenings
    const sameDay = await prisma.screening.findMany({
      where: {
        auditoriumId: parsed.data.auditoriumId,
        screeningDate: parsed.data.screeningDate,
        status: "ACTIVE",
      },
    });

    for (const existing of sameDay) {
      const exStart = toMinutes(existing.showtime);
      const exEnd = toMinutes(existing.endTime);
      if (startMin < exEnd && endMin > exStart) {
        return NextResponse.json(
          {
            error: `Overlaps with existing screening ${existing.showtime}–${existing.endTime} in this auditorium.`,
            code: "SCREENING_OVERLAP",
          },
          { status: 409 }
        );
      }
    }

    const pricing = parsed.data.pricingPaise ?? DEFAULT_PRICING_PAISE;
    const seats = await prisma.seat.findMany({
      where: { auditoriumId: parsed.data.auditoriumId },
      select: { id: true, detailedCategory: true },
    });
    if (seats.length === 0) {
      return NextResponse.json(
        { error: "Auditorium has no seats configured." },
        { status: 400 }
      );
    }

    const screening = await prisma.$transaction(async (tx) => {
      const created = await tx.screening.create({
        data: {
          movieId: parsed.data.movieId,
          auditoriumId: parsed.data.auditoriumId,
          screeningDate: parsed.data.screeningDate,
          showtime: parsed.data.showtime,
          endTime: parsed.data.endTime,
          language: parsed.data.language,
          format: parsed.data.format,
          isDemo: true,
          pricingPaiseJson: pricing,
          status: "ACTIVE",
        },
      });

      await tx.screeningSeat.createMany({
        data: seats.map((s) => ({
          screeningId: created.id,
          seatId: s.id,
          pricePaise: pricing[s.detailedCategory] ?? 39900,
          status: "AVAILABLE",
        })),
      });

      return created;
    });

    await recordAdminAudit({
      eventType: "SCREENING_CREATED",
      actorUserId: auth.user.id,
      actorRole: auth.user.role,
      targetType: "Screening",
      targetId: screening.id,
      ipAddress: getClientIp(req),
      screeningId: screening.id,
      metadata: {
        movieId: screening.movieId,
        auditoriumId: screening.auditoriumId,
        screeningDate: screening.screeningDate,
        showtime: screening.showtime,
      },
    });

    return NextResponse.json({ screening }, { status: 201 });
  } catch {
    return NextResponse.json(
      { error: "Unable to create screening." },
      { status: 500 }
    );
  }
}

export async function PATCH(req: NextRequest) {
  if (!verifySameOrigin(req)) {
    return NextResponse.json({ error: "Invalid origin." }, { status: 403 });
  }
  const auth = await requireAdminPermission(req, "SCREENING_MANAGE");
  if (!auth.ok) return auth.response;

  try {
    const body = await req.json();
    const parsed = PatchScreeningSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid screening update." },
        { status: 400 }
      );
    }

    const existing = await prisma.screening.findUnique({
      where: { id: parsed.data.id },
      include: { _count: { select: { bookings: true } } },
    });
    if (!existing) {
      return NextResponse.json({ error: "Screening not found." }, { status: 404 });
    }

    if (
      existing._count.bookings > 0 &&
      (parsed.data.showtime || parsed.data.endTime)
    ) {
      return NextResponse.json(
        {
          error:
            "Cannot change showtime of a screening with existing reservations. Cancel the screening instead.",
        },
        { status: 409 }
      );
    }

    const updated = await prisma.screening.update({
      where: { id: parsed.data.id },
      data: {
        ...(parsed.data.status ? { status: parsed.data.status } : {}),
        ...(parsed.data.showtime ? { showtime: parsed.data.showtime } : {}),
        ...(parsed.data.endTime ? { endTime: parsed.data.endTime } : {}),
        ...(parsed.data.format ? { format: parsed.data.format } : {}),
      },
    });

    await recordAdminAudit({
      eventType:
        parsed.data.status === "CANCELLED"
          ? "SCREENING_CANCELLED"
          : "SCREENING_UPDATED",
      actorUserId: auth.user.id,
      actorRole: auth.user.role,
      targetType: "Screening",
      targetId: updated.id,
      ipAddress: getClientIp(req),
      screeningId: updated.id,
      metadata: { status: updated.status },
    });

    return NextResponse.json({ screening: updated });
  } catch {
    return NextResponse.json(
      { error: "Unable to update screening." },
      { status: 500 }
    );
  }
}
