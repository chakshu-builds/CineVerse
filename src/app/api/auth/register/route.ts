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

const RegisterSchema = z.object({
  name: z.string().trim().min(2, "Full name is required").max(80),
  email: z.string().trim().email("Valid email address is required").max(120),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters")
    .max(128),
  phone: z
    .string()
    .trim()
    .regex(/^[+\d\s()-]{7,20}$/, "Invalid phone number")
    .optional()
    .or(z.literal("")),
  emailOptIn: z.boolean().optional().default(false),
});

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
      // Account enumeration protection: generic conflict message
      return NextResponse.json(
        { error: "Unable to create account with these details." },
        { status: 409 }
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
