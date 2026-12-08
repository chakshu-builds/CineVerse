import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { PrismaClient } from "@prisma/client";

const BASE_URL = process.env.CINEVERSE_TEST_URL || "http://localhost:3005";
const prisma = new PrismaClient();

function extractCookies(res, existingJar = {}) {
  const jar = { ...existingJar };
  const raw = res.headers.getSetCookie ? res.headers.getSetCookie() : [];
  for (const header of raw) {
    const [pair] = header.split(";");
    const eq = pair.indexOf("=");
    if (eq > 0) {
      const k = pair.slice(0, eq).trim();
      const v = pair.slice(eq + 1).trim();
      if (v) jar[k] = v;
      else delete jar[k];
    }
  }
  return jar;
}

function cookieHeader(jar) {
  return Object.entries(jar)
    .map(([k, v]) => `${k}=${v}`)
    .join("; ");
}

function hashToken(rawToken) {
  const secret =
    process.env.CINEVERSE_SESSION_SECRET ||
    "cineverse-dev-fallback-secret-change-in-production";
  return crypto.createHmac("sha256", secret).update(rawToken).digest("hex");
}

test.describe("CineVerse Phase 3 Auth, Guest Association & Dashboard Suite", () => {
  const suffix = `${Date.now()}_${Math.floor(Math.random() * 10000)}`;
  const userAEmail = `phase3_a_${suffix}@example.com`;
  const userBEmail = `phase3_b_${suffix}@example.com`;
  const pass1 = "CineVersePass#2026";
  const pass2 = "RotatedCinePass#2026";

  let jarA = {};
  let jarB = {};
  let guestBookingRef = null;

  test.after(async () => {
    await prisma.user.deleteMany({
      where: { email: { in: [userAEmail, userBEmail] } },
    });
    await prisma.$disconnect();
  });

  test("1. Rejects unauthenticated access to protected dashboard, watchlist & notification APIs", async () => {
    const [dashRes, watchRes, notifRes, profRes] = await Promise.all([
      fetch(`${BASE_URL}/api/dashboard`),
      fetch(`${BASE_URL}/api/watchlist`),
      fetch(`${BASE_URL}/api/notifications`),
      fetch(`${BASE_URL}/api/account/profile`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: "Hacker" }),
      }),
    ]);

    assert.equal(dashRes.status, 401);
    assert.equal(watchRes.status, 401);
    assert.equal(notifRes.status, 401);
    assert.equal(profRes.status, 401);
  });

  test("2. Preserves guest booking and securely associates it on registration without leaking across accounts", async () => {
    // 1. Guest picks a screening & books a seat without logging in
    const scrRes = await fetch(`${BASE_URL}/api/screenings?movie=ramayana`);
    const scrData = await scrRes.json();
    const screening = scrData.screenings[0];
    assert.ok(screening, "Ramayana screening must exist");

    const seatsRes = await fetch(`${BASE_URL}/api/screenings/${screening.id}/seats`);
    const seatsData = await seatsRes.json();
    const avail = seatsData.seats.find((s) => s.status === "AVAILABLE");
    assert.ok(avail, "Available seat must exist");

    const holdRes = await fetch(`${BASE_URL}/api/holds`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ screeningId: screening.id, seatIds: [avail.seatId] }),
    });
    assert.equal(holdRes.status, 200);
    jarA = extractCookies(holdRes, jarA);
    assert.ok(jarA.cv_guest_session, "Guest session cookie must be set");

    const confirmRes = await fetch(`${BASE_URL}/api/bookings`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Cookie: cookieHeader(jarA),
      },
      body: JSON.stringify({
        screeningId: screening.id,
        seatIds: [avail.seatId],
        customerName: "Phase3 Guest",
        customerEmail: userAEmail,
        guestCount: 1,
        idempotencyKey: `idem-p3-${suffix}`,
      }),
    });
    assert.equal(confirmRes.status, 201);
    const confirmData = await confirmRes.json();
    guestBookingRef = confirmData.booking.bookingRef;

    // 2. Guest registers User A in the same browser session -> booking should auto-associate
    const regRes = await fetch(`${BASE_URL}/api/auth/register`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Cookie: cookieHeader(jarA),
      },
      body: JSON.stringify({
        name: "Aarav Phase3",
        email: userAEmail,
        password: pass1,
        emailOptIn: true,
      }),
    });
    assert.equal(regRes.status, 201);
    const regData = await regRes.json();
    assert.equal(regData.linkedBookings, 1);
    jarA = extractCookies(regRes, jarA);
    assert.ok(jarA.cv_auth_session, "Auth session cookie must be set");

    // 3. Duplicate registration returns enumeration-safe 202 without issuing a session cookie
    const dupRes = await fetch(`${BASE_URL}/api/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "Duplicate",
        email: userAEmail,
        password: pass1,
      }),
    });
    assert.equal(dupRes.status, 202);
    const dupCookies = extractCookies(dupRes);
    assert.equal(dupCookies.cv_auth_session, undefined);

    // 4. Register User B -> must NOT see User A's booking (403 on direct access)
    const regB = await fetch(`${BASE_URL}/api/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "Other User",
        email: userBEmail,
        password: pass1,
      }),
    });
    assert.equal(regB.status, 201);
    jarB = extractCookies(regB, jarB);

    const idorRes = await fetch(`${BASE_URL}/api/bookings/${guestBookingRef}`, {
      headers: { Cookie: cookieHeader(jarB) },
    });
    assert.equal(idorRes.status, 403);
  });

  test("3. Dashboard returns real DB bookings, watchlist persistence & notification preferences", async () => {
    // Add Doomsday & KING to watchlist
    const w1 = await fetch(`${BASE_URL}/api/watchlist`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Cookie: cookieHeader(jarA),
      },
      body: JSON.stringify({ movieId: "doomsday", notifyMe: true }),
    });
    assert.equal(w1.status, 200);

    const w2 = await fetch(`${BASE_URL}/api/watchlist`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Cookie: cookieHeader(jarA),
      },
      body: JSON.stringify({ movieId: "king", notifyMe: false }),
    });
    assert.equal(w2.status, 200);

    // Update notification preferences
    const notifRes = await fetch(`${BASE_URL}/api/notifications`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Cookie: cookieHeader(jarA),
      },
      body: JSON.stringify({ emailOptIn: false, upcomingReleases: true }),
    });
    assert.equal(notifRes.status, 200);

    // Verify dashboard reflects DB state
    const dashRes = await fetch(`${BASE_URL}/api/dashboard`, {
      headers: { Cookie: cookieHeader(jarA) },
    });
    assert.equal(dashRes.status, 200);
    const dash = await dashRes.json();
    assert.ok(
      dash.upcomingBookings.some((b) => b.bookingRef === guestBookingRef),
      "Associated guest booking must appear in User A dashboard"
    );
    assert.equal(dash.watchlist.length, 2);
    assert.equal(dash.notificationPref.emailOptIn, false);

    // Remove KING from watchlist
    const delRes = await fetch(`${BASE_URL}/api/watchlist?movieId=king`, {
      method: "DELETE",
      headers: { Cookie: cookieHeader(jarA) },
    });
    assert.equal(delRes.status, 200);

    const wlRes = await fetch(`${BASE_URL}/api/watchlist`, {
      headers: { Cookie: cookieHeader(jarA) },
    });
    const wlData = await wlRes.json();
    assert.equal(wlData.items.length, 1);
    assert.equal(wlData.items[0].movieId, "doomsday");
  });

  test("4. Enforces uniform invalid credentials, email verification, password recovery & session rotation", async () => {
    // Wrong password & non-existent email return identical 401
    const bad1 = await fetch(`${BASE_URL}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: userAEmail, password: "WrongPassword123" }),
    });
    const bad2 = await fetch(`${BASE_URL}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email: `nonexistent_${suffix}@example.com`,
        password: "WrongPassword123",
      }),
    });
    assert.equal(bad1.status, 401);
    assert.equal(bad2.status, 401);
    assert.deepEqual(await bad1.json(), await bad2.json());

    // Forgot password returns identical 200 for existing and non-existing email
    const fp1 = await fetch(`${BASE_URL}/api/auth/forgot-password`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: userAEmail }),
    });
    const fp2 = await fetch(`${BASE_URL}/api/auth/forgot-password`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: `nobody_${suffix}@example.com` }),
    });
    assert.equal(fp1.status, 200);
    assert.equal(fp2.status, 200);

    // Issue a known single-use EMAIL_VERIFY token and verify once (second use fails)
    const userA = await prisma.user.findUnique({ where: { email: userAEmail } });
    const rawVerify = `verify-${suffix}-${crypto.randomBytes(12).toString("hex")}`;
    await prisma.verificationToken.create({
      data: {
        userId: userA.id,
        tokenHash: hashToken(rawVerify),
        type: "EMAIL_VERIFY",
        expiresAt: new Date(Date.now() + 60_000),
      },
    });
    const v1 = await fetch(`${BASE_URL}/api/auth/verify-email`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token: rawVerify }),
    });
    assert.equal(v1.status, 200);
    const v2 = await fetch(`${BASE_URL}/api/auth/verify-email`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token: rawVerify }),
    });
    assert.equal(v2.status, 400);

    // Issue a known single-use PASSWORD_RESET token -> resets password & revokes prior jarA session
    const rawReset = `reset-${suffix}-${crypto.randomBytes(12).toString("hex")}`;
    await prisma.verificationToken.create({
      data: {
        userId: userA.id,
        tokenHash: hashToken(rawReset),
        type: "PASSWORD_RESET",
        expiresAt: new Date(Date.now() + 60_000),
      },
    });
    const oldJarA = { ...jarA };
    const resetRes = await fetch(`${BASE_URL}/api/auth/reset-password`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token: rawReset, newPassword: pass2 }),
    });
    assert.equal(resetRes.status, 200);
    const newJarA = extractCookies(resetRes);

    // Old session must be revoked (401)
    const oldDash = await fetch(`${BASE_URL}/api/dashboard`, {
      headers: { Cookie: cookieHeader(oldJarA) },
    });
    assert.equal(oldDash.status, 401);

    // New rotated session must work (200)
    const newDash = await fetch(`${BASE_URL}/api/dashboard`, {
      headers: { Cookie: cookieHeader(newJarA) },
    });
    assert.equal(newDash.status, 200);

    // Logout clears session (401 afterwards)
    const logoutRes = await fetch(`${BASE_URL}/api/auth/logout`, {
      method: "POST",
      headers: { Cookie: cookieHeader(newJarA) },
    });
    assert.equal(logoutRes.status, 200);
    const afterLogout = await fetch(`${BASE_URL}/api/dashboard`, {
      headers: { Cookie: cookieHeader(newJarA) },
    });
    assert.equal(afterLogout.status, 401);

    // Login with new password succeeds
    const loginNew = await fetch(`${BASE_URL}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: userAEmail, password: pass2 }),
    });
    assert.equal(loginNew.status, 200);
  });
});
