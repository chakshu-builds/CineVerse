import { NextRequest, NextResponse } from "next/server";
import {
  associateGuestSessionWithUser,
  attachAuthCookie,
  createUserSession,
  isGoogleOAuthConfigured,
} from "@/lib/server/auth";
import { prisma } from "@/lib/server/prisma";
import {
  generateOpaqueToken,
  hashToken,
  verifySignedCookieValue,
} from "@/lib/server/session";

export async function GET(req: NextRequest) {
  if (!isGoogleOAuthConfigured()) {
    return NextResponse.redirect(new URL("/login?error=oauth_unconfigured", req.url));
  }

  const code = req.nextUrl.searchParams.get("code");
  const state = req.nextUrl.searchParams.get("state");
  const expectedState = verifySignedCookieValue(
    req.cookies.get("cv_oauth_state")?.value
  );
  const codeVerifier = verifySignedCookieValue(
    req.cookies.get("cv_oauth_pkce")?.value
  );

  if (
    !code ||
    !state ||
    !expectedState ||
    !codeVerifier ||
    state !== expectedState
  ) {
    return NextResponse.redirect(new URL("/login?error=oauth_state", req.url));
  }

  try {
    const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: process.env.GOOGLE_CLIENT_ID!,
        client_secret: process.env.GOOGLE_CLIENT_SECRET!,
        redirect_uri: process.env.GOOGLE_REDIRECT_URI!,
        code_verifier: codeVerifier,
        grant_type: "authorization_code",
      }),
    });

    if (!tokenRes.ok) {
      return NextResponse.redirect(new URL("/login?error=oauth_token", req.url));
    }
    const tokenJson = (await tokenRes.json()) as { access_token?: string };
    if (!tokenJson.access_token) {
      return NextResponse.redirect(new URL("/login?error=oauth_token", req.url));
    }

    const profileRes = await fetch(
      "https://www.googleapis.com/oauth2/v3/userinfo",
      {
        headers: { Authorization: `Bearer ${tokenJson.access_token}` },
      }
    );
    if (!profileRes.ok) {
      return NextResponse.redirect(new URL("/login?error=oauth_profile", req.url));
    }

    const profile = (await profileRes.json()) as {
      sub?: string;
      email?: string;
      email_verified?: boolean;
      name?: string;
    };
    if (!profile.sub || !profile.email || profile.email_verified !== true) {
      return NextResponse.redirect(new URL("/login?error=oauth_unverified", req.url));
    }

    const email = profile.email.toLowerCase();
    let user = await prisma.user.findUnique({ where: { email } });

    if (!user) {
      const unsubRaw = generateOpaqueToken(24);
      user = await prisma.user.create({
        data: {
          name: profile.name?.trim() || email.split("@")[0],
          email,
          emailVerified: profile.email_verified ? new Date() : null,
          googleId: profile.sub,
          oauthAccounts: {
            create: {
              provider: "google",
              providerAccountId: profile.sub,
            },
          },
          notificationPref: {
            create: {
              emailOptIn: false,
              upcomingReleases: true,
              bookingUpdates: true,
              unsubscribeTokenHash: hashToken(unsubRaw),
            },
          },
        },
      });
    } else if (!user.googleId) {
      user = await prisma.user.update({
        where: { id: user.id },
        data: {
          googleId: profile.sub,
          emailVerified: user.emailVerified ?? (profile.email_verified ? new Date() : null),
          oauthAccounts: {
            connectOrCreate: {
              where: {
                provider_providerAccountId: {
                  provider: "google",
                  providerAccountId: profile.sub,
                },
              },
              create: {
                provider: "google",
                providerAccountId: profile.sub,
              },
            },
          },
        },
      });
    }

    if (user.status === "SUSPENDED") {
      return NextResponse.redirect(new URL("/login?error=suspended", req.url));
    }

    const { rawToken } = await createUserSession(user.id, req);
    await associateGuestSessionWithUser(req, user.id);

    const res = NextResponse.redirect(new URL("/dashboard", req.url));
    res.cookies.delete("cv_oauth_state");
    res.cookies.delete("cv_oauth_pkce");
    attachAuthCookie(res, rawToken);
    return res;
  } catch {
    return NextResponse.redirect(new URL("/login?error=oauth_failed", req.url));
  }
}
