import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  attachAuthCookie,
  consumeVerificationToken,
  createUserSession,
  hashPassword,
  revokeOtherUserSessions,
} from "@/lib/server/auth";
import { prisma } from "@/lib/server/prisma";
import { checkRateLimit } from "@/lib/server/rateLimit";
import { verifySameOrigin } from "@/lib/server/session";

const ResetSchema = z.object({
  token: z.string().trim().min(16).max(256),
  newPassword: z
    .string()
    .min(8, "Password must be at least 8 characters")
    .max(128),
});

export async function POST(req: NextRequest) {
  if (!verifySameOrigin(req)) {
    return NextResponse.json({ error: "Invalid origin." }, { status: 403 });
  }
  const rl = checkRateLimit(req, "auth:reset-password", 10, 15 * 60_000);
  if (!rl.allowed) {
    return NextResponse.json({ error: "Too many attempts." }, { status: 429 });
  }

  try {
    const body = await req.json();
    const parsed = ResetSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid reset request." },
        { status: 400 }
      );
    }

    const consumed = await consumeVerificationToken(
      parsed.data.token,
      "PASSWORD_RESET"
    );
    if (!consumed) {
      return NextResponse.json(
        { error: "Invalid or expired password reset link." },
        { status: 400 }
      );
    }

    const passwordHash = await hashPassword(parsed.data.newPassword);
    await prisma.user.update({
      where: { id: consumed.userId },
      data: { passwordHash },
    });

    // Revoke all existing sessions for this user and rotate into a fresh session
    await revokeOtherUserSessions(consumed.userId);
    const { rawToken } = await createUserSession(consumed.userId, req);

    await prisma.auditLog.create({
      data: {
        eventType: "PASSWORD_RESET_COMPLETED",
        metadataJson: { userId: consumed.userId },
      },
    });

    const res = NextResponse.json({ ok: true });
    attachAuthCookie(res, rawToken);
    return res;
  } catch {
    return NextResponse.json(
      { error: "Unable to reset password." },
      { status: 500 }
    );
  }
}
