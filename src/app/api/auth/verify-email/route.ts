import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { consumeVerificationToken } from "@/lib/server/auth";
import { prisma } from "@/lib/server/prisma";
import { checkRateLimit } from "@/lib/server/rateLimit";
import { verifySameOrigin } from "@/lib/server/session";

const VerifySchema = z.object({
  token: z.string().trim().min(16).max(256),
});

export async function POST(req: NextRequest) {
  if (!verifySameOrigin(req)) {
    return NextResponse.json({ error: "Invalid origin." }, { status: 403 });
  }
  const rl = checkRateLimit(req, "auth:verify-email", 15, 15 * 60_000);
  if (!rl.allowed) {
    return NextResponse.json({ error: "Too many attempts." }, { status: 429 });
  }

  try {
    const body = await req.json();
    const parsed = VerifySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid or expired verification link." },
        { status: 400 }
      );
    }

    const consumed = await consumeVerificationToken(
      parsed.data.token,
      "EMAIL_VERIFY"
    );
    if (!consumed) {
      return NextResponse.json(
        { error: "Invalid or expired verification link." },
        { status: 400 }
      );
    }

    await prisma.user.update({
      where: { id: consumed.userId },
      data: { emailVerified: new Date() },
    });

    await prisma.auditLog.create({
      data: {
        eventType: "EMAIL_VERIFIED",
        metadataJson: { userId: consumed.userId },
      },
    });

    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json(
      { error: "Unable to verify email." },
      { status: 500 }
    );
  }
}
