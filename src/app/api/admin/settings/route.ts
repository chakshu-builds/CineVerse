import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/server/prisma";
import {
  getClientIp,
  recordAdminAudit,
  requireAdminPermission,
} from "@/lib/server/rbac";
import { verifySameOrigin } from "@/lib/server/session";

const SettingsPatchSchema = z
  .object({
    cinemaName: z.string().trim().min(2).max(80).optional(),
    contactEmail: z.string().trim().email().max(120).optional(),
    contactPhone: z
      .string()
      .trim()
      .regex(/^[+\d\s()-]{7,25}$/, "Invalid contact phone")
      .optional(),
    timezone: z.enum(["Asia/Kolkata", "UTC"]).optional(),
    holdDurationMinutes: z.number().int().min(1).max(30).optional(),
    demoFeePaise: z.number().int().min(0).max(50000).optional(),
    maxSeatsPerBooking: z.number().int().min(1).max(20).optional(),
    cancellationPolicy: z.string().trim().min(10).max(500).optional(),
  })
  .strict();

export async function GET(req: NextRequest) {
  const auth = await requireAdminPermission(req, "ADMIN_DASHBOARD_VIEW");
  if (!auth.ok) return auth.response;

  const settings = await prisma.cinemaSettings.upsert({
    where: { id: "default" },
    update: {},
    create: { id: "default" },
  });

  return NextResponse.json({ settings });
}

export async function PATCH(req: NextRequest) {
  if (!verifySameOrigin(req)) {
    return NextResponse.json({ error: "Invalid origin." }, { status: 403 });
  }
  const auth = await requireAdminPermission(req, "SETTINGS_MANAGE");
  if (!auth.ok) return auth.response;

  try {
    const body = await req.json();
    const parsed = SettingsPatchSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid settings." },
        { status: 400 }
      );
    }

    const updated = await prisma.cinemaSettings.upsert({
      where: { id: "default" },
      update: {
        ...parsed.data,
        updatedByUserId: auth.user.id,
      },
      create: {
        id: "default",
        ...parsed.data,
        updatedByUserId: auth.user.id,
      },
    });

    await recordAdminAudit({
      eventType: "SETTINGS_UPDATED",
      actorUserId: auth.user.id,
      actorRole: auth.user.role,
      targetType: "CinemaSettings",
      targetId: "default",
      ipAddress: getClientIp(req),
      metadata: parsed.data as Record<string, unknown>,
    });

    return NextResponse.json({ settings: updated });
  } catch {
    return NextResponse.json(
      { error: "Unable to update settings." },
      { status: 500 }
    );
  }
}
