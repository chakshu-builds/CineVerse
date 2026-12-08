import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { resolveUserSession } from "@/lib/server/auth";
import { prisma } from "@/lib/server/prisma";
import { generateOpaqueToken, hashToken, verifySameOrigin } from "@/lib/server/session";

const NotificationPatchSchema = z.object({
  emailOptIn: z.boolean().optional(),
  upcomingReleases: z.boolean().optional(),
  bookingUpdates: z.boolean().optional(),
});

export async function GET(req: NextRequest) {
  const resolved = await resolveUserSession(req);
  if (!resolved) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  const pref = await prisma.notificationPreference.findUnique({
    where: { userId: resolved.user.id },
    select: {
      emailOptIn: true,
      upcomingReleases: true,
      bookingUpdates: true,
      updatedAt: true,
    },
  });

  return NextResponse.json({
    preference: pref ?? {
      emailOptIn: false,
      upcomingReleases: true,
      bookingUpdates: true,
    },
  });
}

export async function PATCH(req: NextRequest) {
  if (!verifySameOrigin(req)) {
    return NextResponse.json({ error: "Invalid origin." }, { status: 403 });
  }
  const resolved = await resolveUserSession(req);
  if (!resolved) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  try {
    const body = await req.json();
    const parsed = NotificationPatchSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid preferences." }, { status: 400 });
    }

    const unsubRaw = generateOpaqueToken(24);
    const pref = await prisma.notificationPreference.upsert({
      where: { userId: resolved.user.id },
      update: {
        ...(parsed.data.emailOptIn !== undefined ? { emailOptIn: parsed.data.emailOptIn } : {}),
        ...(parsed.data.upcomingReleases !== undefined
          ? { upcomingReleases: parsed.data.upcomingReleases }
          : {}),
        ...(parsed.data.bookingUpdates !== undefined
          ? { bookingUpdates: parsed.data.bookingUpdates }
          : {}),
      },
      create: {
        userId: resolved.user.id,
        emailOptIn: parsed.data.emailOptIn ?? false,
        upcomingReleases: parsed.data.upcomingReleases ?? true,
        bookingUpdates: parsed.data.bookingUpdates ?? true,
        unsubscribeTokenHash: hashToken(unsubRaw),
      },
      select: {
        emailOptIn: true,
        upcomingReleases: true,
        bookingUpdates: true,
        updatedAt: true,
      },
    });

    return NextResponse.json({ preference: pref });
  } catch {
    return NextResponse.json(
      { error: "Unable to update notification preferences." },
      { status: 500 }
    );
  }
}
