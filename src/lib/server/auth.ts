import bcrypt from "bcryptjs";
import { NextRequest, NextResponse } from "next/server";
import { VerificationTokenType } from "@prisma/client";
import { prisma } from "./prisma";
import {
  generateOpaqueToken,
  hashToken,
  resolveGuestSession,
  signCookieValue,
  verifySignedCookieValue,
} from "./session";

export const AUTH_SESSION_COOKIE = "cv_auth_session";
const AUTH_SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days
const BCRYPT_ROUNDS = 12;

export function isGoogleOAuthConfigured(): boolean {
  return Boolean(
    process.env.GOOGLE_CLIENT_ID &&
      process.env.GOOGLE_CLIENT_SECRET &&
      process.env.GOOGLE_REDIRECT_URI
  );
}

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, BCRYPT_ROUNDS);
}

export async function verifyPassword(
  password: string,
  passwordHash: string
): Promise<boolean> {
  return bcrypt.compare(password, passwordHash);
}

export async function createUserSession(userId: string, req?: NextRequest) {
  const rawToken = generateOpaqueToken(32);
  const sessionTokenHash = hashToken(rawToken);
  const expiresAt = new Date(Date.now() + AUTH_SESSION_TTL_MS);

  const userAgent = req?.headers.get("user-agent")?.slice(0, 255) ?? null;
  const ipAddress =
    req?.headers.get("x-forwarded-for")?.split(",")[0]?.trim().slice(0, 64) ??
    null;

  const session = await prisma.userSession.create({
    data: {
      userId,
      sessionTokenHash,
      userAgent,
      ipAddress,
      expiresAt,
    },
  });

  return { session, rawToken };
}

export async function resolveUserSession(req: NextRequest) {
  const cookieVal = req.cookies.get(AUTH_SESSION_COOKIE)?.value;
  const rawToken = verifySignedCookieValue(cookieVal);
  if (!rawToken) return null;

  const sessionTokenHash = hashToken(rawToken);
  const session = await prisma.userSession.findUnique({
    where: { sessionTokenHash },
    include: {
      user: {
        select: {
          id: true,
          name: true,
          email: true,
          emailVerified: true,
          phone: true,
          googleId: true,
          role: true,
          status: true,
          mfaEnabled: true,
          createdAt: true,
        },
      },
    },
  });

  if (
    !session ||
    session.expiresAt <= new Date() ||
    session.user.status === "SUSPENDED"
  ) {
    return null;
  }

  return { session, user: session.user, rawToken };
}

export async function rotateUserSession(
  currentSessionId: string,
  res: NextResponse
): Promise<string> {
  const rawToken = generateOpaqueToken(32);
  const sessionTokenHash = hashToken(rawToken);
  const expiresAt = new Date(Date.now() + AUTH_SESSION_TTL_MS);

  await prisma.userSession.update({
    where: { id: currentSessionId },
    data: {
      sessionTokenHash,
      expiresAt,
      lastSeenAt: new Date(),
    },
  });

  attachAuthCookie(res, rawToken);
  return rawToken;
}

export async function revokeOtherUserSessions(
  userId: string,
  keepSessionId?: string
): Promise<void> {
  await prisma.userSession.deleteMany({
    where: {
      userId,
      ...(keepSessionId ? { id: { not: keepSessionId } } : {}),
    },
  });
}

export function attachAuthCookie(res: NextResponse, rawToken: string): void {
  res.cookies.set(AUTH_SESSION_COOKIE, signCookieValue(rawToken), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: Math.floor(AUTH_SESSION_TTL_MS / 1000),
  });
}

export function clearAuthCookie(res: NextResponse): void {
  res.cookies.set(AUTH_SESSION_COOKIE, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });
}

export async function createVerificationToken(
  userId: string,
  type: VerificationTokenType,
  ttlMs: number
): Promise<string> {
  const rawToken = generateOpaqueToken(32);
  const tokenHash = hashToken(rawToken);
  const expiresAt = new Date(Date.now() + ttlMs);

  await prisma.$transaction(async (tx) => {
    await tx.verificationToken.updateMany({
      where: { userId, type, usedAt: null },
      data: { usedAt: new Date() },
    });
    await tx.verificationToken.create({
      data: {
        userId,
        tokenHash,
        type,
        expiresAt,
      },
    });
  });

  return rawToken;
}

export async function consumeVerificationToken(
  rawToken: string,
  type: VerificationTokenType
): Promise<{ userId: string } | null> {
  const tokenHash = hashToken(rawToken);
  const now = new Date();

  return prisma.$transaction(async (tx) => {
    const record = await tx.verificationToken.findUnique({
      where: { tokenHash },
    });
    if (
      !record ||
      record.type !== type ||
      record.usedAt !== null ||
      record.expiresAt <= now
    ) {
      return null;
    }

    const updated = await tx.verificationToken.updateMany({
      where: { id: record.id, usedAt: null },
      data: { usedAt: now },
    });
    if (updated.count === 0) return null;

    return { userId: record.userId };
  });
}

/**
 * Safely associates eligible bookings and active holds from the caller's
 * signed GuestSession cookie with the newly authenticated User.
 * Never transfers bookings or guest sessions already owned by another user.
 */
export async function associateGuestSessionWithUser(
  req: NextRequest,
  userId: string
): Promise<{ linkedBookings: number }> {
  const resolvedGuest = await resolveGuestSession(req);
  if (!resolvedGuest) {
    return { linkedBookings: 0 };
  }

  const { session: guestSession } = resolvedGuest;
  if (guestSession.userId && guestSession.userId !== userId) {
    // Guest session already belongs to a different account; refuse transfer.
    return { linkedBookings: 0 };
  }

  return prisma.$transaction(async (tx) => {
    if (!guestSession.userId) {
      await tx.guestSession.updateMany({
        where: { id: guestSession.id, userId: null },
        data: { userId },
      });
    }

    const linked = await tx.booking.updateMany({
      where: {
        guestSessionId: guestSession.id,
        userId: null,
      },
      data: { userId },
    });

    if (linked.count > 0) {
      await tx.auditLog.create({
        data: {
          eventType: "GUEST_BOOKINGS_ASSOCIATED",
          actorSessionId: guestSession.id,
          metadataJson: { userId, linkedCount: linked.count },
        },
      });
    }

    return { linkedBookings: linked.count };
  });
}
