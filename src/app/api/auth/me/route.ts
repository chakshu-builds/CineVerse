import { NextRequest, NextResponse } from "next/server";
import { isGoogleOAuthConfigured, resolveUserSession } from "@/lib/server/auth";

export async function GET(req: NextRequest) {
  const resolved = await resolveUserSession(req);
  const googleOAuthEnabled = isGoogleOAuthConfigured();

  if (!resolved) {
    return NextResponse.json({
      authenticated: false,
      user: null,
      googleOAuthEnabled,
    });
  }

  return NextResponse.json({
    authenticated: true,
    user: {
      id: resolved.user.id,
      name: resolved.user.name,
      email: resolved.user.email,
      emailVerified: resolved.user.emailVerified,
      phone: resolved.user.phone,
      role: resolved.user.role,
      mfaEnabled: resolved.user.mfaEnabled,
      mfaVerified: resolved.session.mfaVerified,
      hasGoogleOAuth: Boolean(resolved.user.googleId),
      createdAt: resolved.user.createdAt,
    },
    googleOAuthEnabled,
  });
}
