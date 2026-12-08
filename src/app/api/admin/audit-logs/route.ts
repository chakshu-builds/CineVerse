import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/server/prisma";
import { requireAdminPermission } from "@/lib/server/rbac";

export async function GET(req: NextRequest) {
  const auth = await requireAdminPermission(req, "AUDIT_VIEW");
  if (!auth.ok) return auth.response;

  const eventType = req.nextUrl.searchParams.get("eventType")?.trim() || undefined;
  const limit = Math.min(
    200,
    Math.max(10, Number(req.nextUrl.searchParams.get("limit") || "80"))
  );

  const logs = await prisma.auditLog.findMany({
    where: eventType ? { eventType } : undefined,
    orderBy: { createdAt: "desc" },
    take: limit,
  });

  // Resolve actor emails cleanly without exposing tokens or hashes
  const actorIds = Array.from(
    new Set(logs.map((l) => l.actorUserId).filter((v): v is string => Boolean(v)))
  );
  const actors = actorIds.length
    ? await prisma.user.findMany({
        where: { id: { in: actorIds } },
        select: { id: true, name: true, email: true, role: true },
      })
    : [];
  const actorMap = new Map(actors.map((a) => [a.id, a]));

  return NextResponse.json({
    logs: logs.map((l) => ({
      id: l.id,
      eventType: l.eventType,
      actorUserId: l.actorUserId,
      actorRole: l.actorRole,
      actor: l.actorUserId ? actorMap.get(l.actorUserId) ?? null : null,
      targetType: l.targetType,
      targetId: l.targetId,
      ipAddress: l.ipAddress,
      screeningId: l.screeningId,
      bookingId: l.bookingId,
      seatIds: l.seatIds,
      metadataJson: l.metadataJson,
      createdAt: l.createdAt.toISOString(),
    })),
  });
}
