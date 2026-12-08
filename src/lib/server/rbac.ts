import { NextRequest, NextResponse } from "next/server";
import { UserRole } from "@prisma/client";
import { resolveUserSession } from "./auth";
import { prisma } from "./prisma";

export type AdminPermission =
  | "ADMIN_DASHBOARD_VIEW"
  | "MOVIE_MANAGE"
  | "SCREENING_MANAGE"
  | "SEAT_BLOCK"
  | "RESERVATION_VIEW"
  | "RESERVATION_CANCEL"
  | "TICKET_SCAN"
  | "CUSTOMER_VIEW"
  | "CUSTOMER_SUSPEND"
  | "SETTINGS_MANAGE"
  | "ANALYTICS_EXPORT"
  | "AUDIT_VIEW"
  | "ROLE_MANAGE";

export const ROLE_PERMISSIONS: Record<UserRole, AdminPermission[]> = {
  CUSTOMER: [],
  STAFF: [
    "ADMIN_DASHBOARD_VIEW",
    "RESERVATION_VIEW",
    "TICKET_SCAN",
    "CUSTOMER_VIEW",
  ],
  MANAGER: [
    "ADMIN_DASHBOARD_VIEW",
    "MOVIE_MANAGE",
    "SCREENING_MANAGE",
    "SEAT_BLOCK",
    "RESERVATION_VIEW",
    "RESERVATION_CANCEL",
    "TICKET_SCAN",
    "CUSTOMER_VIEW",
    "CUSTOMER_SUSPEND",
    "ANALYTICS_EXPORT",
    "AUDIT_VIEW",
  ],
  SUPER_ADMIN: [
    "ADMIN_DASHBOARD_VIEW",
    "MOVIE_MANAGE",
    "SCREENING_MANAGE",
    "SEAT_BLOCK",
    "RESERVATION_VIEW",
    "RESERVATION_CANCEL",
    "TICKET_SCAN",
    "CUSTOMER_VIEW",
    "CUSTOMER_SUSPEND",
    "SETTINGS_MANAGE",
    "ANALYTICS_EXPORT",
    "AUDIT_VIEW",
    "ROLE_MANAGE",
  ],
};

export function hasPermission(
  role: UserRole,
  permission: AdminPermission
): boolean {
  return ROLE_PERMISSIONS[role]?.includes(permission) ?? false;
}

export function getClientIp(req: NextRequest): string | null {
  return (
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim().slice(0, 64) ??
    null
  );
}

export type AdminAuthResult =
  | {
      ok: true;
      user: {
        id: string;
        name: string;
        email: string;
        role: UserRole;
        emailVerified: Date;
        mfaEnabled: boolean;
      };
      session: {
        id: string;
        mfaVerified: boolean;
      };
      permissions: AdminPermission[];
    }
  | {
      ok: false;
      response: NextResponse;
    };

export async function requireAdminPermission(
  req: NextRequest,
  permission: AdminPermission,
  options?: { allowPendingMfa?: boolean }
): Promise<AdminAuthResult> {
  const resolved = await resolveUserSession(req);
  if (!resolved) {
    return {
      ok: false,
      response: NextResponse.json({ error: "Unauthorized." }, { status: 401 }),
    };
  }

  const { user, session } = resolved;

  if (user.status === "SUSPENDED") {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Account is suspended.", code: "ACCOUNT_SUSPENDED" },
        { status: 403 }
      ),
    };
  }

  if (user.role === "CUSTOMER" || !hasPermission(user.role, permission)) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Insufficient administrative permissions.", code: "FORBIDDEN" },
        { status: 403 }
      ),
    };
  }

  if (!user.emailVerified) {
    return {
      ok: false,
      response: NextResponse.json(
        {
          error: "Verified email is required for administrative access.",
          code: "EMAIL_NOT_VERIFIED",
        },
        { status: 403 }
      ),
    };
  }

  if (!options?.allowPendingMfa && user.mfaEnabled && !session.mfaVerified) {
    return {
      ok: false,
      response: NextResponse.json(
        {
          error: "Administrator MFA verification is required.",
          code: "MFA_REQUIRED",
        },
        { status: 403 }
      ),
    };
  }

  return {
    ok: true,
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      role: user.role,
      emailVerified: user.emailVerified,
      mfaEnabled: user.mfaEnabled,
    },
    session: {
      id: session.id,
      mfaVerified: session.mfaVerified,
    },
    permissions: ROLE_PERMISSIONS[user.role],
  };
}

export async function recordAdminAudit(params: {
  eventType: string;
  actorUserId: string;
  actorRole: UserRole;
  targetType?: string;
  targetId?: string;
  ipAddress?: string | null;
  screeningId?: string;
  bookingId?: string;
  seatIds?: string[];
  metadata?: Record<string, unknown>;
}) {
  await prisma.auditLog.create({
    data: {
      eventType: params.eventType,
      actorUserId: params.actorUserId,
      actorRole: params.actorRole,
      targetType: params.targetType ?? null,
      targetId: params.targetId ?? null,
      ipAddress: params.ipAddress ?? null,
      screeningId: params.screeningId ?? null,
      bookingId: params.bookingId ?? null,
      seatIds: params.seatIds ?? [],
      metadataJson: (params.metadata ?? {}) as object,
    },
  });
}

/**
 * Neutralizes spreadsheet formula injection (=, +, -, @, tab, CR) and quotes CSV cells.
 */
export function sanitizeCsvCell(raw: string | number | null | undefined): string {
  const str = String(raw ?? "");
  const trimmed = str.replace(/\r?\n/g, " ");
  const safe = /^[=+\-@\t\r]/.test(trimmed) ? `'${trimmed}` : trimmed;
  return `"${safe.replace(/"/g, '""')}"`;
}

/**
 * Validates artwork and HLS media URLs: permits local app-relative paths (/...)
 * or public HTTPS URLs, blocking unsafe schemes and private/loopback SSRF targets.
 */
export function isSafeMediaUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith("/") && !trimmed.startsWith("//")) {
    return !trimmed.includes("..");
  }
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:") return false;
    const host = parsed.hostname.toLowerCase();
    if (
      host === "localhost" ||
      host === "127.0.0.1" ||
      host === "::1" ||
      host.startsWith("10.") ||
      host.startsWith("192.168.") ||
      host.startsWith("169.254.") ||
      /^172\.(1[6-9]|2\d|3[01])\./.test(host)
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}
