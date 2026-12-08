import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createVerificationToken } from "@/lib/server/auth";
import { prisma } from "@/lib/server/prisma";
import { checkRateLimit } from "@/lib/server/rateLimit";
import { verifySameOrigin } from "@/lib/server/session";

const ForgotSchema = z.object({
  email: z.string().trim().email().max(120),
});

export async function POST(req: NextRequest) {
  if (!verifySameOrigin(req)) {
    return NextResponse.json({ error: "Invalid origin." }, { status: 403 });
  }
  const rl = checkRateLimit(req, "auth:forgot-password", 10, 15 * 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many recovery requests. Please wait a few minutes." },
      { status: 429 }
    );
  }

  try {
    const body = await req.json();
    const parsed = ForgotSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Please enter a valid email address." },
        { status: 400 }
      );
    }

    const email = parsed.data.email.toLowerCase();
    const user = await prisma.user.findUnique({
      where: { email },
      select: { id: true },
    });

    if (user) {
      // 30-minute single-use password reset token
      await createVerificationToken(user.id, "PASSWORD_RESET", 30 * 60 * 1000);
      await prisma.auditLog.create({
        data: {
          eventType: "PASSWORD_RESET_REQUESTED",
          metadataJson: { userId: user.id },
        },
      });
    }

    // Account enumeration protection: identical response whether or not user exists
    return NextResponse.json({
      ok: true,
      message:
        "If an account exists for that email address, password recovery instructions have been prepared.",
      emailProviderConfigured: Boolean(
        process.env.SMTP_HOST || process.env.RESEND_API_KEY
      ),
    });
  } catch {
    return NextResponse.json(
      { error: "Unable to process recovery request." },
      { status: 500 }
    );
  }
}
