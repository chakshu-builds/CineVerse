import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { prisma } from "./prisma";

interface BucketEntry {
  count: number;
  resetAt: number;
}

const buckets = new Map<string, BucketEntry>();

function getClientKey(req: NextRequest): string {
  const forwarded = req.headers.get("x-forwarded-for");
  const ip = forwarded ? forwarded.split(",")[0].trim() : "local";
  return crypto.createHash("sha256").update(ip).digest("hex").slice(0, 16);
}

export function checkRateLimit(
  req: NextRequest,
  routeKey: string,
  maxRequests = 60,
  windowMs = 60_000
): { allowed: boolean; remaining: number; resetAt: number } {
  const key = `${getClientKey(req)}:${routeKey}`;
  const now = Date.now();
  const existing = buckets.get(key);

  if (!existing || existing.resetAt <= now) {
    const entry = { count: 1, resetAt: now + windowMs };
    buckets.set(key, entry);
    return { allowed: true, remaining: maxRequests - 1, resetAt: entry.resetAt };
  }

  existing.count += 1;
  const allowed = existing.count <= maxRequests;
  return {
    allowed,
    remaining: Math.max(0, maxRequests - existing.count),
    resetAt: existing.resetAt,
  };
}

/**
 * PostgreSQL-backed sliding-window rate limiter shared across Vercel serverless instances.
 * Falls back to in-memory checkRateLimit if database connectivity is unavailable.
 */
export async function checkDistributedRateLimit(
  req: NextRequest,
  routeKey: string,
  maxRequests = 30,
  windowMs = 60_000
): Promise<{ allowed: boolean; remaining: number; resetAt: number }> {
  const l1 = checkRateLimit(req, `dist:${routeKey}`, maxRequests, windowMs);
  if (!l1.allowed) return l1;

  const eventType = `RATE_LIMIT:${routeKey}:${getClientKey(req)}`;
  const now = Date.now();
  const windowStart = new Date(now - windowMs);
  try {
    const recentCount = await prisma.auditLog.count({
      where: {
        eventType,
        createdAt: { gte: windowStart },
      },
    });
    if (recentCount >= maxRequests) {
      return { allowed: false, remaining: 0, resetAt: now + windowMs };
    }
    await prisma.auditLog.create({
      data: {
        eventType,
        metadataJson: { route: routeKey },
      },
    });
    return {
      allowed: true,
      remaining: Math.max(0, maxRequests - recentCount - 1),
      resetAt: now + windowMs,
    };
  } catch {
    return l1;
  }
}

export async function readJsonWithLimit(
  req: NextRequest,
  maxBytes = 65_536
): Promise<{ ok: true; data: unknown } | { ok: false; response: NextResponse }> {
  const contentLength = Number(req.headers.get("content-length") || "0");
  if (Number.isFinite(contentLength) && contentLength > maxBytes) {
    return {
      ok: false,
      response: NextResponse.json({ error: "Payload too large." }, { status: 413 }),
    };
  }
  const raw = await req.text();
  if (Buffer.byteLength(raw, "utf8") > maxBytes) {
    return {
      ok: false,
      response: NextResponse.json({ error: "Payload too large." }, { status: 413 }),
    };
  }
  try {
    return { ok: true, data: JSON.parse(raw) };
  } catch {
    return {
      ok: false,
      response: NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 }),
    };
  }
}
