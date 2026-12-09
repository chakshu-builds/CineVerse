import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "./prisma";

export const GUEST_SESSION_COOKIE = "cv_guest_session";
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

function getSessionSecret(): string {
  const secret = process.env.CINEVERSE_SESSION_SECRET?.trim();
  if (!secret) {
    if (process.env.VERCEL === "1") {
      throw new Error("CINEVERSE_SESSION_SECRET must be configured in Vercel production.");
    }
    return "cineverse-dev-fallback-secret-change-in-production";
  }
  return secret;
}

export function generateOpaqueToken(bytes = 32): string {
  return crypto.randomBytes(bytes).toString("hex");
}

export function hashToken(rawToken: string): string {
  return crypto
    .createHmac("sha256", getSessionSecret())
    .update(rawToken)
    .digest("hex");
}

export function signCookieValue(rawToken: string): string {
  const sig = crypto
    .createHmac("sha256", getSessionSecret())
    .update(rawToken)
    .digest("hex");
  return `${rawToken}.${sig}`;
}

export function verifySignedCookieValue(cookieVal: string | undefined): string | null {
  if (!cookieVal) return null;
  const parts = cookieVal.split(".");
  if (parts.length !== 2) return null;
  const [rawToken, sig] = parts;
  if (!rawToken || !sig) return null;
  const expected = crypto
    .createHmac("sha256", getSessionSecret())
    .update(rawToken)
    .digest("hex");
  try {
    const a = Buffer.from(sig, "hex");
    const b = Buffer.from(expected, "hex");
    if (a.length !== b.length) return null;
    return crypto.timingSafeEqual(a, b) ? rawToken : null;
  } catch {
    return null;
  }
}

export async function resolveGuestSession(req: NextRequest) {
  const cookieVal = req.cookies.get(GUEST_SESSION_COOKIE)?.value;
  const rawToken = verifySignedCookieValue(cookieVal);
  if (!rawToken) return null;
  const sessionTokenHash = hashToken(rawToken);
  const session = await prisma.guestSession.findUnique({
    where: { sessionTokenHash },
  });
  if (!session || session.expiresAt <= new Date()) {
    return null;
  }
  return { session, rawToken };
}

export async function getOrCreateGuestSession(req: NextRequest) {
  const existing = await resolveGuestSession(req);
  if (existing) {
    return { ...existing, isNew: false };
  }
  const rawToken = generateOpaqueToken(32);
  const sessionTokenHash = hashToken(rawToken);
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);
  const session = await prisma.guestSession.create({
    data: {
      sessionTokenHash,
      expiresAt,
    },
  });
  return { session, rawToken, isNew: true };
}

export function attachSessionCookie(res: NextResponse, rawToken: string): void {
  res.cookies.set(GUEST_SESSION_COOKIE, signCookieValue(rawToken), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: Math.floor(SESSION_TTL_MS / 1000),
  });
}

/**
 * Basic same-origin CSRF check for mutating requests from browsers.
 */
export function verifySameOrigin(req: NextRequest): boolean {
  const origin = req.headers.get("origin");
  if (!origin) return true; // Non-browser / same-origin curl / test runner
  const host = req.headers.get("host");
  if (!host) return false;
  try {
    const originHost = new URL(origin).host;
    return originHost === host;
  } catch {
    return false;
  }
}
