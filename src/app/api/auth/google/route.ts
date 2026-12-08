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
  const params = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID!,
    redirect_uri: process.env.GOOGLE_REDIRECT_URI!,
    response_type: "code",
    scope: "openid email profile",
    state,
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
  return res;
}
