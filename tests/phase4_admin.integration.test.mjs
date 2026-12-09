import test from "node:test";
import assert from "node:assert/strict";
import bcrypt from "bcryptjs";
import { PrismaClient } from "@prisma/client";

const BASE_URL = process.env.CINEVERSE_TEST_URL || "http://localhost:3005";
const prisma = new PrismaClient();

function extractCookies(res, existing = {}) {
  const jar = { ...existing };
  const raw = res.headers.getSetCookie ? res.headers.getSetCookie() : [];
  for (const h of raw) {
    const [pair] = h.split(";");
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

async function loginAs(email, password) {
  const res = await fetch(`${BASE_URL}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  assert.equal(res.status, 200, `Login failed for ${email}`);
  return extractCookies(res);
}

test.describe("CineVerse Phase 4 Admin RBAC, Operations & Security Suite", () => {
  const suffix = `${Date.now()}_${Math.floor(Math.random() * 10000)}`;
  const pass = "AdminSuitePass#2026";
  const custEmail = `p4_cust_${suffix}@example.com`;
  const staffEmail = `p4_staff_${suffix}@example.com`;
  const mgrEmail = `p4_mgr_${suffix}@example.com`;
  const superEmail = `p4_super_${suffix}@example.com`;
  const testMovieId = `p4-movie-${suffix.replace(/_/g, "-")}`;

  let custJar = {};
  let staffJar = {};
  let mgrJar = {};
  let superJar = {};
  let createdScreeningId = null;

  test.before(async () => {
    const hash = await bcrypt.hash(pass, 10);
    await prisma.user.createMany({
      data: [
        {
          name: "Phase4 Customer",
          email: custEmail,
          passwordHash: hash,
          role: "CUSTOMER",
          status: "ACTIVE",
          emailVerified: new Date(),
        },
        {
          name: "Phase4 Staff",
          email: staffEmail,
          passwordHash: hash,
          role: "STAFF",
          status: "ACTIVE",
          emailVerified: new Date(),
        },
        {
          name: "Phase4 Manager",
          email: mgrEmail,
          passwordHash: hash,
          role: "MANAGER",
          status: "ACTIVE",
          emailVerified: new Date(),
        },
        {
          name: "Phase4 SuperAdmin",
          email: superEmail,
          passwordHash: hash,
          role: "SUPER_ADMIN",
          status: "ACTIVE",
          emailVerified: new Date(),
        },
      ],
    });

    [custJar, staffJar, mgrJar, superJar] = await Promise.all([
      loginAs(custEmail, pass),
      loginAs(staffEmail, pass),
      loginAs(mgrEmail, pass),
      loginAs(superEmail, pass),
    ]);
  });

  test.after(async () => {
    if (createdScreeningId) {
      await prisma.booking.deleteMany({ where: { screeningId: createdScreeningId } });
      await prisma.screening.deleteMany({ where: { id: createdScreeningId } });
    }
    await prisma.movie.deleteMany({ where: { id: testMovieId } });
    await prisma.user.deleteMany({
      where: { email: { in: [custEmail, staffEmail, mgrEmail, superEmail] } },
    });
    await prisma.$disconnect();
  });

  test("1. Denies CUSTOMER access to all admin APIs & blocks privilege escalation on registration", async () => {
    const endpoints = [
      ["GET", "/api/admin/overview"],
      ["GET", "/api/admin/movies"],
      ["GET", "/api/admin/screenings"],
      ["GET", "/api/admin/reservations"],
      ["GET", "/api/admin/customers"],
      ["GET", "/api/admin/analytics"],
      ["GET", "/api/admin/settings"],
      ["GET", "/api/admin/audit-logs"],
    ];
    for (const [method, url] of endpoints) {
      const r = await fetch(`${BASE_URL}${url}`, {
        method,
        headers: { Cookie: cookieHeader(custJar) },
      });
      assert.equal(r.status, 403, `Expected 403 for CUSTOMER on ${url}`);
    }

    // Public customer registration route is removed (404)
    const escRes = await fetch(`${BASE_URL}/api/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "Escalate",
        email: `esc_${suffix}@example.com`,
        password: pass,
        role: "SUPER_ADMIN",
      }),
    });
    assert.equal(escRes.status, 404);
  });

  test("2. Enforces STAFF vs MANAGER vs SUPER_ADMIN permission boundaries", async () => {
    // STAFF can view overview & reservations, but NOT movies/settings/audit/roles
    assert.equal(
      (await fetch(`${BASE_URL}/api/admin/overview`, { headers: { Cookie: cookieHeader(staffJar) } })).status,
      200
    );
    assert.equal(
      (await fetch(`${BASE_URL}/api/admin/reservations`, { headers: { Cookie: cookieHeader(staffJar) } })).status,
      200
    );
    assert.equal(
      (
        await fetch(`${BASE_URL}/api/admin/movies`, {
          method: "POST",
          headers: { "Content-Type": "application/json", Cookie: cookieHeader(staffJar) },
          body: JSON.stringify({ id: "x", title: "X" }),
        })
      ).status,
      403
    );
    assert.equal(
      (
        await fetch(`${BASE_URL}/api/admin/settings`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json", Cookie: cookieHeader(staffJar) },
          body: JSON.stringify({ cinemaName: "Hacked" }),
        })
      ).status,
      403
    );
    assert.equal(
      (await fetch(`${BASE_URL}/api/admin/audit-logs`, { headers: { Cookie: cookieHeader(staffJar) } })).status,
      403
    );

    // MANAGER can view audit-logs & analytics, but CANNOT modify CinemaSettings or user roles
    assert.equal(
      (await fetch(`${BASE_URL}/api/admin/audit-logs`, { headers: { Cookie: cookieHeader(mgrJar) } })).status,
      200
    );
    assert.equal(
      (
        await fetch(`${BASE_URL}/api/admin/settings`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json", Cookie: cookieHeader(mgrJar) },
          body: JSON.stringify({ cinemaName: "ManagerOverride" }),
        })
      ).status,
      403
    );
    const custRow = await prisma.user.findUnique({ where: { email: custEmail } });
    assert.equal(
      (
        await fetch(`${BASE_URL}/api/admin/customers`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json", Cookie: cookieHeader(mgrJar) },
          body: JSON.stringify({ action: "set_role", userId: custRow.id, role: "MANAGER" }),
        })
      ).status,
      403
    );

    // SUPER_ADMIN can update settings
    const sRes = await fetch(`${BASE_URL}/api/admin/settings`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Cookie: cookieHeader(superJar) },
      body: JSON.stringify({ cinemaName: "CineVerse Grand" }),
    });
    assert.equal(sRes.status, 200);
  });

  test("3. Movie CRUD with SSRF URL validation, Screening overlap prevention & 250-seat creation", async () => {
    // Reject unsafe SSRF/internal URL
    const badMovie = await fetch(`${BASE_URL}/api/admin/movies`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: cookieHeader(mgrJar) },
      body: JSON.stringify({
        id: testMovieId,
        title: "Test Film",
        tagline: "Tagline",
        subtitle: "2026 · IMAX",
        description: "A long enough test description for validation.",
        genre: "Drama",
        backdropSrc: "https://127.0.0.1/internal.png",
        hlsStreamSrc: "/Streams/doomsday/master.m3u8",
        languages: ["English"],
      }),
    });
    assert.equal(badMovie.status, 400);

    // Valid movie create
    const goodMovie = await fetch(`${BASE_URL}/api/admin/movies`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: cookieHeader(mgrJar) },
      body: JSON.stringify({
        id: testMovieId,
        title: "Test Film",
        tagline: "Tagline",
        subtitle: "2026 · IMAX",
        description: "A long enough test description for validation.",
        genre: "Drama",
        backdropSrc: "/backdrops/doomsday.webp",
        hlsStreamSrc: "/Streams/doomsday/master.m3u8",
        languages: ["English"],
        isActive: false,
      }),
    });
    assert.equal(goodMovie.status, 201);

    // Look up an existing seeded auditorium ID dynamically
    const scrListRes = await fetch(`${BASE_URL}/api/admin/screenings`, {
      headers: { Cookie: cookieHeader(mgrJar) },
    });
    const scrListData = await scrListRes.json();
    const audId = scrListData.auditoriums[0].id;

    const randDay = String((Math.floor(Math.random() * 27) + 1)).padStart(2, "0");
    const randMonth = String((Math.floor(Math.random() * 12) + 1)).padStart(2, "0");
    const testDate = `2031-${randMonth}-${randDay}`;

    // Create a screening in that auditorium on testDate 14:00-16:30
    const s1 = await fetch(`${BASE_URL}/api/admin/screenings`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: cookieHeader(mgrJar) },
      body: JSON.stringify({
        movieId: testMovieId,
        auditoriumId: audId,
        screeningDate: testDate,
        showtime: "14:00",
        endTime: "16:30",
        language: "English",
      }),
    });
    assert.equal(s1.status, 201);
    const s1Data = await s1.json();
    createdScreeningId = s1Data.screening.id;

    // Overlapping screening 15:30-18:00 in same auditorium & date must fail with 409
    const overlap = await fetch(`${BASE_URL}/api/admin/screenings`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: cookieHeader(mgrJar) },
      body: JSON.stringify({
        movieId: testMovieId,
        auditoriumId: audId,
        screeningDate: testDate,
        showtime: "15:30",
        endTime: "18:00",
        language: "English",
      }),
    });
    assert.equal(overlap.status, 409);
  });

  test("4. Seat blocking, pricing, reservation cancellation, ticket invalidation, simultaneous QR redemption & CSV safety", async () => {
    assert.ok(createdScreeningId, "Screening must exist");
    const seatsRes = await fetch(
      `${BASE_URL}/api/admin/seats?screeningId=${createdScreeningId}`,
      { headers: { Cookie: cookieHeader(mgrJar) } }
    );
    const seatsData = await seatsRes.json();
    assert.equal(seatsData.seats.length, 250);
    const seat1 = seatsData.seats[0];
    const seat2 = seatsData.seats[1];

    // Block seat1 -> customer hold on seat1 must fail (409)
    const blockRes = await fetch(`${BASE_URL}/api/admin/seats`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: cookieHeader(mgrJar) },
      body: JSON.stringify({
        action: "block",
        screeningId: createdScreeningId,
        seatIds: [seat1.seatId],
      }),
    });
    assert.equal(blockRes.status, 200);

    const holdBlocked = await fetch(`${BASE_URL}/api/holds`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: cookieHeader(custJar) },
      body: JSON.stringify({
        screeningId: createdScreeningId,
        seatIds: [seat1.seatId],
      }),
    });
    assert.equal(holdBlocked.status, 409);

    // Hold & confirm seat2 with formula-like customer name to test CSV injection protection
    const holdSeat2 = await fetch(`${BASE_URL}/api/holds`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: cookieHeader(custJar) },
      body: JSON.stringify({
        screeningId: createdScreeningId,
        seatIds: [seat2.seatId],
      }),
    });
    assert.equal(holdSeat2.status, 200);
    const holdJar = extractCookies(holdSeat2, custJar);

    const confirmRes = await fetch(`${BASE_URL}/api/bookings`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: cookieHeader(holdJar) },
      body: JSON.stringify({
        screeningId: createdScreeningId,
        seatIds: [seat2.seatId],
        customerName: "=CMD|'/C calc'!A0",
        customerEmail: custEmail,
        customerPhone: "+919876543210",
        guestCount: 1,
        idempotencyKey: `idem-p4-${suffix}`,
      }),
    });
    assert.equal(confirmRes.status, 201);
    const confirmData = await confirmRes.json();
    const bookingRef = confirmData.booking.bookingRef;
    const ticket = confirmData.booking.tickets[0];

    // Manager CANNOT block an already BOOKED seat (409)
    const blockBooked = await fetch(`${BASE_URL}/api/admin/seats`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: cookieHeader(mgrJar) },
      body: JSON.stringify({
        action: "block",
        screeningId: createdScreeningId,
        seatIds: [seat2.seatId],
      }),
    });
    assert.equal(blockBooked.status, 409);

    // Simultaneous QR ticket redemption race: exactly one 200 VALID_ADMITTED and one 409 ALREADY_CHECKED_IN
    const [r1, r2] = await Promise.all([
      fetch(`${BASE_URL}/api/admin/tickets/redeem`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Cookie: cookieHeader(staffJar) },
        body: JSON.stringify({ codeOrToken: ticket.verificationToken }),
      }),
      fetch(`${BASE_URL}/api/admin/tickets/redeem`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Cookie: cookieHeader(staffJar) },
        body: JSON.stringify({ codeOrToken: ticket.verificationToken }),
      }),
    ]);
    assert.deepEqual([r1.status, r2.status].sort((a, b) => a - b), [200, 409]);

    // CSV export escapes spreadsheet formula injection
    const csvRes = await fetch(`${BASE_URL}/api/admin/analytics/export`, {
      headers: { Cookie: cookieHeader(mgrJar) },
    });
    assert.equal(csvRes.status, 200);
    const csvText = await csvRes.text();
    assert.ok(
      csvText.includes(`"'=CMD|'/C calc'!A0"`),
      "CSV must neutralize leading '=' formula injection"
    );

    // Cancel reservation -> releases seat2 & invalidates ticket
    const cancelRes = await fetch(
      `${BASE_URL}/api/admin/reservations/${bookingRef}/cancel`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json", Cookie: cookieHeader(mgrJar) },
        body: JSON.stringify({ reason: "Phase 4 test cancellation" }),
      }
    );
    assert.equal(cancelRes.status, 200);

    // Ticket verify endpoint must now reject cancelled ticket
    const verifyCancelled = await fetch(
      `${BASE_URL}/api/tickets/verify?token=${ticket.verificationToken}`
    );
    assert.equal(verifyCancelled.status, 404);

    // Audit logs recorded administrative actions
    const auditRes = await fetch(`${BASE_URL}/api/admin/audit-logs`, {
      headers: { Cookie: cookieHeader(mgrJar) },
    });
    assert.equal(auditRes.status, 200);
    const auditData = await auditRes.json();
    const eventTypes = new Set(auditData.logs.map((l) => l.eventType));
    assert.ok(eventTypes.has("MOVIE_CREATED"));
    assert.ok(eventTypes.has("SCREENING_CREATED"));
    assert.ok(eventTypes.has("SEATS_BLOCKED"));
    assert.ok(eventTypes.has("TICKET_REDEEMED"));
    assert.ok(eventTypes.has("RESERVATION_CANCELLED"));
  });
});
