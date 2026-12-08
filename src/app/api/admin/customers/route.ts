import { NextRequest, NextResponse } from "next/server";
import { AccountStatus, UserRole } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/server/prisma";
import {
  getClientIp,
  hasPermission,
  recordAdminAudit,
  requireAdminPermission,
} from "@/lib/server/rbac";
import { verifySameOrigin } from "@/lib/server/session";

const PatchCustomerSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("set_status"),
    userId: z.string().min(1).max(64),
    status: z.nativeEnum(AccountStatus),
  }),
  z.object({
    action: z.literal("set_role"),
    userId: z.string().min(1).max(64),
    role: z.nativeEnum(UserRole),
  }),
]);

export async function GET(req: NextRequest) {
  const auth = await requireAdminPermission(req, "CUSTOMER_VIEW");
  if (!auth.ok) return auth.response;

  const canSeeFull = hasPermission(auth.user.role, "CUSTOMER_SUSPEND");
  const q = req.nextUrl.searchParams.get("q")?.trim();

  const users = await prisma.user.findMany({
    where: q
      ? {
          OR: [
            { name: { contains: q, mode: "insensitive" } },
            { email: { contains: q, mode: "insensitive" } },
          ],
        }
      : undefined,
    select: {
      id: true,
      name: true,
      email: true,
      phone: true,
      role: true,
      status: true,
      emailVerified: true,
      mfaEnabled: true,
      createdAt: true,
      _count: { select: { bookings: true, watchlist: true } },
    },
    orderBy: { createdAt: "desc" },
    take: 100,
  });

  return NextResponse.json({
    customers: users.map((u) => ({
      id: u.id,
      name: u.name,
      email: canSeeFull
        ? u.email
        : u.email.replace(/(^.).+(@.+)/, "$1***$2"),
      phone: canSeeFull ? u.phone : null,
      role: u.role,
      status: u.status,
      emailVerified: Boolean(u.emailVerified),
      mfaEnabled: u.mfaEnabled,
      bookingCount: u._count.bookings,
      watchlistCount: u._count.watchlist,
      createdAt: u.createdAt.toISOString(),
    })),
  });
}

export async function PATCH(req: NextRequest) {
  if (!verifySameOrigin(req)) {
    return NextResponse.json({ error: "Invalid origin." }, { status: 403 });
  }

  try {
    const body = await req.json();
    const parsed = PatchCustomerSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid request." }, { status: 400 });
    }

    if (parsed.data.action === "set_role") {
      const auth = await requireAdminPermission(req, "ROLE_MANAGE");
      if (!auth.ok) return auth.response;

      if (parsed.data.userId === auth.user.id) {
        return NextResponse.json(
          { error: "Cannot change your own role." },
          { status: 400 }
        );
      }

      const updated = await prisma.user.update({
        where: { id: parsed.data.userId },
        data: { role: parsed.data.role },
        select: { id: true, role: true, email: true },
      });

      await recordAdminAudit({
        eventType: "USER_ROLE_CHANGED",
        actorUserId: auth.user.id,
        actorRole: auth.user.role,
        targetType: "User",
        targetId: updated.id,
        ipAddress: getClientIp(req),
        metadata: { newRole: updated.role },
      });

      return NextResponse.json({ user: updated });
    }

    // set_status (suspend / activate)
    const auth = await requireAdminPermission(req, "CUSTOMER_SUSPEND");
    if (!auth.ok) return auth.response;

    if (parsed.data.userId === auth.user.id) {
      return NextResponse.json(
        { error: "Cannot suspend your own account." },
        { status: 400 }
      );
    }

    const nextStatus = parsed.data.status;
    const targetUserId = parsed.data.userId;

    const updated = await prisma.$transaction(async (tx) => {
      const u = await tx.user.update({
        where: { id: targetUserId },
        data: { status: nextStatus },
        select: { id: true, status: true, role: true },
      });
      if (nextStatus === "SUSPENDED") {
        // Immediately revoke all active sessions for suspended user
        await tx.userSession.deleteMany({
          where: { userId: u.id },
        });
      }
      return u;
    });

    await recordAdminAudit({
      eventType:
        parsed.data.status === "SUSPENDED"
          ? "ACCOUNT_SUSPENDED"
          : "ACCOUNT_REACTIVATED",
      actorUserId: auth.user.id,
      actorRole: auth.user.role,
      targetType: "User",
      targetId: updated.id,
      ipAddress: getClientIp(req),
      metadata: { status: updated.status },
    });

    return NextResponse.json({ user: updated });
  } catch {
    return NextResponse.json(
      { error: "Unable to update account." },
      { status: 500 }
    );
  }
}
