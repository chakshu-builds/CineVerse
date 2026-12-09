import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import QRCode from "qrcode";
import { rotateUserSession } from "@/lib/server/auth";
import {
  buildTotpUri,
  decryptMfaSecret,
  encryptMfaSecret,
  generateTotpSecret,
  verifyTotpCode,
} from "@/lib/server/mfa";
import { prisma } from "@/lib/server/prisma";
import { checkDistributedRateLimit, readJsonWithLimit } from "@/lib/server/rateLimit";
import {
  getClientIp,
  recordAdminAudit,
  requireAdminPermission,
} from "@/lib/server/rbac";
import { verifySameOrigin } from "@/lib/server/session";

const MfaVerifySchema = z.object({
  action: z.enum(["setup", "verify"]),
  code: z.string().trim().min(6).max(10).optional(),
  secret: z.string().trim().min(16).max(64).optional(),
});

export async function GET(req: NextRequest) {
  const auth = await requireAdminPermission(req, "ADMIN_DASHBOARD_VIEW", {
    allowPendingMfa: true,
  });
  if (!auth.ok) return auth.response;

  return NextResponse.json({
    mfaEnabled: auth.user.mfaEnabled,
    mfaVerified: auth.session.mfaVerified,
    role: auth.user.role,
    permissions: auth.permissions,
  });
}

export async function POST(req: NextRequest) {
  if (!verifySameOrigin(req)) {
    return NextResponse.json({ error: "Invalid origin." }, { status: 403 });
  }
  const rl = await checkDistributedRateLimit(req, "admin:mfa", 20, 15 * 60_000);
  if (!rl.allowed) {
    return NextResponse.json({ error: "Too many MFA attempts." }, { status: 429 });
  }

  const auth = await requireAdminPermission(req, "ADMIN_DASHBOARD_VIEW", {
    allowPendingMfa: true,
  });
  if (!auth.ok) return auth.response;

  try {
    const bodyResult = await readJsonWithLimit(req, 16_384);
    if (!bodyResult.ok) return bodyResult.response;
    const body = bodyResult.data;
    const parsed = MfaVerifySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid MFA request." }, { status: 400 });
    }

    if (parsed.data.action === "setup") {
      const secret = generateTotpSecret();
      const uri = buildTotpUri(auth.user.email, secret);
      const qrDataUrl = await QRCode.toDataURL(uri, {
        width: 200,
        margin: 1,
        color: { dark: "#0D090B", light: "#F7F3EE" },
      });
      return NextResponse.json({ secret, uri, qrDataUrl });
    }

    // action === "verify"
    const code = parsed.data.code ?? "";
    const dbUser = await prisma.user.findUnique({
      where: { id: auth.user.id },
      select: { mfaEnabled: true, mfaSecretEnc: true },
    });

    let secretToCheck: string | null = null;
    let enablingNew = false;

    if (dbUser?.mfaEnabled && dbUser.mfaSecretEnc) {
      secretToCheck = decryptMfaSecret(dbUser.mfaSecretEnc);
    } else if (parsed.data.secret) {
      secretToCheck = parsed.data.secret;
      enablingNew = true;
    }

    if (!secretToCheck || !verifyTotpCode(secretToCheck, code)) {
      return NextResponse.json(
        { error: "Invalid authenticator code." },
        { status: 400 }
      );
    }

    if (enablingNew) {
      await prisma.user.update({
        where: { id: auth.user.id },
        data: {
          mfaEnabled: true,
          mfaSecretEnc: encryptMfaSecret(secretToCheck),
          mfaVerifiedAt: new Date(),
        },
      });
    }

    await prisma.userSession.update({
      where: { id: auth.session.id },
      data: { mfaVerified: true },
    });

    await recordAdminAudit({
      eventType: enablingNew ? "ADMIN_MFA_ENABLED" : "ADMIN_MFA_VERIFIED",
      actorUserId: auth.user.id,
      actorRole: auth.user.role,
      targetType: "User",
      targetId: auth.user.id,
      ipAddress: getClientIp(req),
    });

    const res = NextResponse.json({ ok: true, mfaVerified: true });
    await rotateUserSession(auth.session.id, res);
    return res;
  } catch {
    return NextResponse.json(
      { error: "Unable to process MFA request." },
      { status: 500 }
    );
  }
}
