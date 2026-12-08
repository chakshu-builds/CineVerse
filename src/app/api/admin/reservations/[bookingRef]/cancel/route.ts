import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/server/prisma";
import {
  getClientIp,
  recordAdminAudit,
  requireAdminPermission,
} from "@/lib/server/rbac";
import { verifySameOrigin } from "@/lib/server/session";

const CancelSchema = z.object({
  reason: z.string().trim().min(3).max(200).optional(),
});

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ bookingRef: string }> }
) {
  if (!verifySameOrigin(req)) {
    return NextResponse.json({ error: "Invalid origin." }, { status: 403 });
  }
  const auth = await requireAdminPermission(req, "RESERVATION_CANCEL");
  if (!auth.ok) return auth.response;

  const { bookingRef } = await context.params;
  const body = await req.json().catch(() => ({}));
  const parsed = CancelSchema.safeParse(body);
  const reason = parsed.success ? parsed.data.reason : undefined;

  try {
    const result = await prisma.$transaction(
      async (tx) => {
        const booking = await tx.booking.findUnique({
          where: { bookingRef },
          include: { items: true },
        });
        if (!booking) return { kind: "NOT_FOUND" as const };
        if (booking.status === "CANCELLED") {
          return { kind: "ALREADY_CANCELLED" as const };
        }

        await tx.booking.update({
          where: { id: booking.id },
          data: { status: "CANCELLED" },
        });

        // Release booked seats back to AVAILABLE
        await tx.screeningSeat.updateMany({
          where: {
            id: { in: booking.items.map((i) => i.screeningSeatId) },
            status: "BOOKED",
          },
          data: { status: "AVAILABLE" },
        });

        // Invalidate associated tickets atomically
        await tx.ticket.updateMany({
          where: { bookingId: booking.id },
          data: {
            status: "CANCELLED",
            cancelledAt: new Date(),
          },
        });

        return {
          kind: "CANCELLED" as const,
          bookingId: booking.id,
          screeningId: booking.screeningId,
          seatIds: booking.items.map((i) => i.seatId),
        };
      },
      { maxWait: 10_000, timeout: 15_000 }
    );

    if (result.kind === "NOT_FOUND") {
      return NextResponse.json({ error: "Booking not found." }, { status: 404 });
    }
    if (result.kind === "ALREADY_CANCELLED") {
      return NextResponse.json(
        { error: "Reservation is already cancelled." },
        { status: 409 }
      );
    }

    await recordAdminAudit({
      eventType: "RESERVATION_CANCELLED",
      actorUserId: auth.user.id,
      actorRole: auth.user.role,
      targetType: "Booking",
      targetId: bookingRef,
      ipAddress: getClientIp(req),
      bookingId: result.bookingId,
      screeningId: result.screeningId,
      seatIds: result.seatIds,
      metadata: { reason: reason ?? "Administrative cancellation" },
    });

    return NextResponse.json({ ok: true, bookingRef, status: "CANCELLED" });
  } catch {
    return NextResponse.json(
      { error: "Unable to cancel reservation." },
      { status: 500 }
    );
  }
}
