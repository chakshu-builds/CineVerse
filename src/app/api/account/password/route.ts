import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  hashPassword,
  resolveUserSession,
  revokeOtherUserSessions,
  rotateUserSession,
  verifyPassword,
} from "@/lib/server/auth";
import { prisma } from "@/lib/server/prisma";
import { checkRateLimit } from "@/lib/server/rateLimit";
import { verifySameOrigin } from "@/lib/server/session";

const PasswordSchema = z.object({
  currentPassword: z.string().min(1).max(128).optional(),
  newPassword: z
    .string()
    .min(8, "New password must be at least 8 characters")
    .max(128),
});

export async function POST(req: NextRequest) {
  if (!verifySameOrigin(req)) {
    return NextResponse.json({ error: "Invalid origin." }, { status: 403 });
  }
  const rl = checkRateLimit(req, "account:password", 10, 15 * 60_000);
  if (!rl.allowed) {
    return NextResponse.json({ error: "Too many attempts." }, { status: 429 });
  }

  const resolved = await resolveUserSession(req);
  if (!resolved) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  try {
    const body = await req.json();
    const parsed = PasswordSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid password payload." },
        { status: 400 }
      );
    }

    const dbUser = await prisma.user.findUnique({
      where: { id: resolved.user.id },
      select: { id: true, passwordHash: true },
    });
    if (!dbUser) {
      return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
    }

    if (dbUser.passwordHash) {
      if (
        !parsed.data.currentPassword ||
        !(await verifyPassword(parsed.data.currentPassword, dbUser.passwordHash))
      ) {
        return NextResponse.json(
          { error: "Current password is incorrect." },
          { status: 400 }
        );
      }
    }

    const newHash = await hashPassword(parsed.data.newPassword);
    await prisma.user.update({
      where: { id: dbUser.id },
      data: { passwordHash: newHash },
    });

    await revokeOtherUserSessions(dbUser.id, resolved.session.id);
    const res = NextResponse.json({ ok: true });
    await rotateUserSession(resolved.session.id, res);

    await prisma.auditLog.create({
      data: {
        eventType: "PASSWORD_CHANGED",
        metadataJson: { userId: dbUser.id },
      },
    });

    return res;
  } catch {
    return NextResponse.json(
      { error: "Unable to update password." },
      { status: 500 }
    );
  }
}
