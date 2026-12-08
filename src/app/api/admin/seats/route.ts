import { NextRequest, NextResponse } from "next/server";
import { DetailedCategory } from "@prisma/client";
import { z } from "zod";
import { releaseExpiredHolds } from "@/lib/server/bookingService";
import { prisma } from "@/lib/server/prisma";
import {
  getClientIp,
  recordAdminAudit,
  requireAdminPermission,
} from "@/lib/server/rbac";
import { verifySameOrigin } from "@/lib/server/session";

const SeatActionSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.enum(["block", "unblock"]),
    screeningId: z.string().min(1).max(64),
    seatIds: z.array(z.string().min(1).max(64)).min(1).max(50),
  }),
  z.object({
    action: z.literal("update_pricing"),
    screeningId: z.string().min(1).max(64),
    category: z.nativeEnum(DetailedCategory),
    pricePaise: z.number().int().min(5000).max(500000),
  }),
]);

export async function GET(req: NextRequest) {
  const auth = await requireAdminPermission(req, "ADMIN_DASHBOARD_VIEW");
  if (!auth.ok) return auth.response;

  const screeningId = req.nextUrl.searchParams.get("screeningId");
  if (!screeningId) {
    return NextResponse.json({ error: "screeningId is required." }, { status: 400 });
  }

  await prisma.$transaction(async (tx) => {
    await releaseExpiredHolds(tx, screeningId);
  });

  const screening = await prisma.screening.findUnique({
    where: { id: screeningId },
    include: {
      movie: { select: { title: true } },
      auditorium: { select: { name: true } },
      screeningSeats: {
        include: {
          seat: true,
          activeHold: { select: { expiresAt: true } },
        },
        orderBy: [{ seat: { row: "asc" } }, { seat: { seatNumber: "asc" } }],
      },
    },
  });

  if (!screening) {
    return NextResponse.json({ error: "Screening not found." }, { status: 404 });
  }

  return NextResponse.json({
    screening: {
      id: screening.id,
      movieTitle: screening.movie.title,
      auditoriumName: screening.auditorium.name,
      screeningDate: screening.screeningDate,
      showtime: screening.showtime,
      language: screening.language,
      pricingPaiseJson: screening.pricingPaiseJson,
    },
    seats: screening.screeningSeats.map((ss) => ({
      id: ss.id,
      seatId: ss.seatId,
      displayCode: ss.seat.displayCode,
      row: ss.seat.row,
      seatNumber: ss.seat.seatNumber,
      detailedCategory: ss.seat.detailedCategory,
      deck: ss.seat.deck,
      sofaPairLabel: ss.seat.sofaPairLabel,
      pricePaise: ss.pricePaise,
      status: ss.status,
      holdExpiresAt: ss.activeHold?.expiresAt.toISOString() ?? null,
    })),
  });
}

export async function POST(req: NextRequest) {
  if (!verifySameOrigin(req)) {
    return NextResponse.json({ error: "Invalid origin." }, { status: 403 });
  }
  const auth = await requireAdminPermission(req, "SEAT_BLOCK");
  if (!auth.ok) return auth.response;

  try {
    const body = await req.json();
    const parsed = SeatActionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid seat action." },
        { status: 400 }
      );
    }

    if (parsed.data.action === "update_pricing") {
      const { screeningId, category, pricePaise } = parsed.data;
      const result = await prisma.$transaction(
        async (tx) => {
          const screening = await tx.screening.findUnique({
            where: { id: screeningId },
          });
          if (!screening) return null;

          const pricing = {
            ...(screening.pricingPaiseJson as Record<string, number>),
            [category]: pricePaise,
          };
          await tx.screening.update({
            where: { id: screeningId },
            data: { pricingPaiseJson: pricing },
          });

          // Only update AVAILABLE/BLOCKED seats; never retroactively mutate BOOKED or active HELD seats
          const updated = await tx.screeningSeat.updateMany({
            where: {
              screeningId,
              status: { in: ["AVAILABLE", "BLOCKED"] },
              seat: { detailedCategory: category },
            },
            data: { pricePaise },
          });
          return { updatedCount: updated.count };
        },
        { maxWait: 10_000, timeout: 15_000 }
      );

      if (!result) {
        return NextResponse.json({ error: "Screening not found." }, { status: 404 });
      }

      await recordAdminAudit({
        eventType: "SCREENING_PRICING_UPDATED",
        actorUserId: auth.user.id,
        actorRole: auth.user.role,
        targetType: "Screening",
        targetId: screeningId,
        ipAddress: getClientIp(req),
        screeningId,
        metadata: { category, pricePaise, updatedSeats: result.updatedCount },
      });

      return NextResponse.json({ ok: true, ...result });
    }

    // Block or unblock seats atomically
    const { action, screeningId, seatIds } = parsed.data;
    const uniqueSeatIds = Array.from(new Set(seatIds));

    const txResult = await prisma.$transaction(
      async (tx) => {
        await releaseExpiredHolds(tx, screeningId);

        if (action === "block") {
          const updated = await tx.screeningSeat.updateMany({
            where: {
              screeningId,
              seatId: { in: uniqueSeatIds },
              status: "AVAILABLE",
            },
            data: { status: "BLOCKED" },
          });
          return { affected: updated.count };
        } else {
          const updated = await tx.screeningSeat.updateMany({
            where: {
              screeningId,
              seatId: { in: uniqueSeatIds },
              status: "BLOCKED",
            },
            data: { status: "AVAILABLE" },
          });
          return { affected: updated.count };
        }
      },
      { maxWait: 10_000, timeout: 15_000 }
    );

    if (txResult.affected === 0) {
      return NextResponse.json(
        {
          error:
            action === "block"
              ? "No selected seats were AVAILABLE (active holds or bookings cannot be overwritten)."
              : "No selected seats were BLOCKED.",
          code: "SEAT_STATE_CONFLICT",
        },
        { status: 409 }
      );
    }

    await recordAdminAudit({
      eventType: action === "block" ? "SEATS_BLOCKED" : "SEATS_UNBLOCKED",
      actorUserId: auth.user.id,
      actorRole: auth.user.role,
      targetType: "Screening",
      targetId: screeningId,
      ipAddress: getClientIp(req),
      screeningId,
      seatIds: uniqueSeatIds,
      metadata: { affected: txResult.affected },
    });

    return NextResponse.json({ ok: true, affected: txResult.affected });
  } catch {
    return NextResponse.json(
      { error: "Unable to update seats." },
      { status: 500 }
    );
  }
}
