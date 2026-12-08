import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { isGoogleOAuthConfigured } from "@/lib/server/auth";
import { generateOpaqueToken, signCookieValue } from "@/lib/server/session";

export async function GET() {
  if (!isGoogleOAuthConfigured()) {
    return NextResponse.json(
      { error: "Google sign-in is not configured in this environment." },
      { status: 503 }
    );
  }

  const state = generateOpaqueToken(16);
  const codeVerifier = generateOpaqueToken(32);
  const codeChallenge = crypto
    .createHash("sha256")
    .update(codeVerifier)
    .digest("base64url");

  const params = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID!,
    redirect_uri: process.env.GOOGLE_REDIRECT_URI!,
    response_type: "code",
    scope: "openid email profile",
    state,
    code_challenge: codeChallenge,
    code_challenge_method: "S256",
    prompt: "select_account",
  });

  const res = NextResponse.redirect(
    `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`
  );
  res.cookies.set("cv_oauth_state", signCookieValue(state), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 600,
  });
  res.cookies.set("cv_oauth_pkce", signCookieValue(codeVerifier), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 600,
  });
  return res;
}
