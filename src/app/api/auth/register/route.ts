import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  associateGuestSessionWithUser,
  attachAuthCookie,
  createUserSession,
  createVerificationToken,
  hashPassword,
} from "@/lib/server/auth";
import { prisma } from "@/lib/server/prisma";
import { checkRateLimit } from "@/lib/server/rateLimit";
import { generateOpaqueToken, hashToken, verifySameOrigin } from "@/lib/server/session";

const RegisterSchema = z
  .object({
    name: z.string().trim().min(2, "Full name is required").max(80),
    email: z.string().trim().email("Valid email address is required").max(120),
    password: z
      .string()
      .min(8, "Password must be at least 8 characters")
      .refine((p) => Buffer.byteLength(p, "utf8") <= 72, {
        message: "Password must be at most 72 bytes",
      }),
    phone: z
      .string()
      .trim()
      .regex(/^[+\d\s()-]{7,20}$/, "Invalid phone number")
      .optional()
      .or(z.literal("")),
    emailOptIn: z.boolean().optional().default(false),
  })
  .strict(); // Reject unexpected fields (e.g., role, status) to prevent privilege escalation

export async function POST(req: NextRequest) {
  if (!verifySameOrigin(req)) {
    return NextResponse.json({ error: "Invalid origin." }, { status: 403 });
  }
  const rl = checkRateLimit(req, "auth:register", 10, 15 * 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many registration attempts. Please try again shortly." },
      { status: 429 }
    );
  }

  try {
    const body = await req.json();
    const parsed = RegisterSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid registration details." },
        { status: 400 }
      );
    }

    const email = parsed.data.email.toLowerCase();
    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) {
      // Account enumeration protection: equalize timing & return uniform 202 without issuing a session cookie
      await hashPassword(parsed.data.password);
      return NextResponse.json(
        {
          ok: true,
          message:
            "If this email address is eligible, your account has been prepared. If you already have an account, please sign in.",
        },
        { status: 202 }
      );
    }

    const passwordHash = await hashPassword(parsed.data.password);
    const unsubRaw = generateOpaqueToken(24);

    const user = await prisma.user.create({
      data: {
        name: parsed.data.name,
        email,
        passwordHash,
        phone: parsed.data.phone || null,
        notificationPref: {
          create: {
            emailOptIn: parsed.data.emailOptIn,
            upcomingReleases: true,
            bookingUpdates: true,
            unsubscribeTokenHash: hashToken(unsubRaw),
          },
        },
      },
      select: {
        id: true,
        name: true,
        email: true,
        emailVerified: true,
        phone: true,
        createdAt: true,
      },
    });

    await createVerificationToken(user.id, "EMAIL_VERIFY", 24 * 60 * 60 * 1000);
    await prisma.auditLog.create({
      data: {
        eventType: "USER_REGISTERED",
        metadataJson: { userId: user.id },
      },
    });

    const { rawToken } = await createUserSession(user.id, req);
    const { linkedBookings } = await associateGuestSessionWithUser(req, user.id);

    const res = NextResponse.json(
      {
        user,
        linkedBookings,
        emailProviderConfigured: Boolean(process.env.SMTP_HOST || process.env.RESEND_API_KEY),
      },
      { status: 201 }
    );
    attachAuthCookie(res, rawToken);
    return res;
  } catch {
    return NextResponse.json(
      { error: "Unable to complete registration." },
      { status: 500 }
    );
  }
}
