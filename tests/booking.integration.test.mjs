import { after, before, describe, it } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();
const BASE_URL = process.env.CINEVERSE_TEST_URL || "http://localhost:3000";

function hashToken(raw) {
  const secret =
    process.env.CINEVERSE_SESSION_SECRET ||
    "cineverse-dev-fallback-secret-change-in-production";
  return crypto.createHmac("sha256", secret).update(raw).digest("hex");
}

describe("CineVerse Phase 2 Transactional Booking & Security Suite", () => {
  let testScreeningId = "";
  let sessionACookie = "";
  let sessionBCookie = "";
  let sessionAId = "";
  let sessionBId = "";

  before(async () => {
    // Create an isolated test screening with all 250 real seats
    const allSeats = await prisma.seat.findMany({
      where: { auditoriumId: "cineverse-grand" },
    });
    const screening = await prisma.screening.create({
      data: {
        movieId: "king",
        auditoriumId: "cineverse-grand",
        screeningDate: "2099-12-31",
        showtime: "23:55",
        language: "Hindi",
        isDemo: true,
        pricingPaiseJson: {
          CLASSIC: 24900,
          PRIME: 39900,
          ROYAL_RECLINER: 59900,
          ROYAL_SOFA: 79900,
          VIP_LOUNGE: 99900,
          BALCONY: 49900,
        },
        status: "ACTIVE",
      },
    });
    testScreeningId = screening.id;

    const priceByCat = {
      CLASSIC: 24900,
      PRIME: 39900,
      ROYAL_RECLINER: 59900,
      ROYAL_SOFA: 79900,
      VIP_LOUNGE: 99900,
      BALCONY: 49900,
    };
    await prisma.screeningSeat.createMany({
      data: allSeats.map((s) => ({
        screeningId: testScreeningId,
        seatId: s.id,
        pricePaise: priceByCat[s.detailedCategory],
        status: "AVAILABLE",
      })),
    });

    // Acquire two separate HTTP-only guest session cookies via /seats endpoint
    const rA = await fetch(`${BASE_URL}/api/screenings/${testScreeningId}/seats`);
    assert.equal(rA.status, 200);
    sessionACookie = (rA.headers.get("set-cookie") || "").split(";")[0];

    const rB = await fetch(`${BASE_URL}/api/screenings/${testScreeningId}/seats`);
    assert.equal(rB.status, 200);
    sessionBCookie = (rB.headers.get("set-cookie") || "").split(";")[0];

    const rawA = decodeURIComponent(sessionACookie.split("=")[1] || "").split(".")[0];
    const rawB = decodeURIComponent(sessionBCookie.split("=")[1] || "").split(".")[0];
    const sA = await prisma.guestSession.findUnique({ where: { sessionTokenHash: hashToken(rawA) } });
    const sB = await prisma.guestSession.findUnique({ where: { sessionTokenHash: hashToken(rawB) } });
    sessionAId = sA.id;
    sessionBId = sB.id;
  });

  after(async () => {
    if (testScreeningId) {
      await prisma.booking.deleteMany({ where: { screeningId: testScreeningId } });
      await prisma.screening.delete({ where: { id: testScreeningId } }).catch(() => {});
    }
    if (sessionAId || sessionBId) {
      await prisma.guestSession.deleteMany({
        where: { id: { in: [sessionAId, sessionBId].filter(Boolean) } },
      });
    }
    await prisma.$disconnect();
  });

  it("1. Imports all 250 seats from seats.json with exact category counts", async () => {
    const seats = await prisma.seat.findMany({ where: { auditoriumId: "cineverse-grand" } });
    assert.equal(seats.length, 250);
    const counts = seats.reduce((acc, s) => {
      acc[s.detailedCategory] = (acc[s.detailedCategory] ?? 0) + 1;
      return acc;
    }, {});
    assert.deepEqual(counts, {
      CLASSIC: 80,
      PRIME: 100,
      ROYAL_RECLINER: 16,
      ROYAL_SOFA: 12,
      VIP_LOUNGE: 2,
      BALCONY: 40,
    });
  });

  it("2. Serves accurate integer paise pricing & 250 seats via API", async () => {
    const res = await fetch(`${BASE_URL}/api/screenings/${testScreeningId}/seats`);
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.equal(data.seats.length, 250);
    const byId = new Map(data.seats.map((s) => [s.seatId, s]));
    assert.equal(byId.get("SEAT_CLASSIC_A_001").pricePaise, 24900);
    assert.equal(byId.get("SEAT_PRIME_E_001").pricePaise, 39900);
    assert.equal(byId.get("SEAT_ROYAL_R1_001").pricePaise, 59900);
    assert.equal(byId.get("SEAT_ROYAL_R2_002").pricePaise, 79900);
    assert.equal(byId.get("SEAT_ROYAL_R2_001").pricePaise, 99900);
    assert.equal(byId.get("SEAT_BALCONY_B1_001").pricePaise, 49900);
  });

  it("3. Allows independent Royal Sofa occupant hold & multiple-seat selection", async () => {
    const holdRes = await fetch(`${BASE_URL}/api/holds`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: sessionACookie },
      body: JSON.stringify({
        screeningId: testScreeningId,
        seatIds: ["SEAT_ROYAL_R2_002", "SEAT_BALCONY_B1_001"],
      }),
    });
    assert.equal(holdRes.status, 200);
    const holdData = await holdRes.json();
    assert.equal(holdData.subtotalPaise, 79900 + 49900);

    // Partner seat on same double sofa remains AVAILABLE
    const availRes = await fetch(`${BASE_URL}/api/screenings/${testScreeningId}/seats`, {
      headers: { Cookie: sessionBCookie },
    });
    const availData = await availRes.json();
    const partner = availData.seats.find((s) => s.seatId === "SEAT_ROYAL_R2_003");
    assert.equal(partner.status, "AVAILABLE");

    const relRes = await fetch(`${BASE_URL}/api/holds/release`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: sessionACookie },
      body: JSON.stringify({
        screeningId: testScreeningId,
        seatIds: ["SEAT_ROYAL_R2_002", "SEAT_BALCONY_B1_001"],
      }),
    });
    assert.equal(relRes.status, 200);
  });

  it("4. Prevents concurrent seat hold race condition", async () => {
    const [r1, r2] = await Promise.all([
      fetch(`${BASE_URL}/api/holds`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Cookie: sessionACookie },
        body: JSON.stringify({ screeningId: testScreeningId, seatIds: ["SEAT_PRIME_E_005"] }),
      }),
      fetch(`${BASE_URL}/api/holds`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Cookie: sessionBCookie },
        body: JSON.stringify({ screeningId: testScreeningId, seatIds: ["SEAT_PRIME_E_005"] }),
      }),
    ]);

    const statuses = [r1.status, r2.status].sort();
    assert.deepEqual(statuses, [200, 409]);

    const winnerCookie = r1.status === 200 ? sessionACookie : sessionBCookie;
    await fetch(`${BASE_URL}/api/holds/release`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: winnerCookie },
      body: JSON.stringify({ screeningId: testScreeningId, seatIds: ["SEAT_PRIME_E_005"] }),
    });
  });

  it("5. Rejects unauthorized hold release (403)", async () => {
    const h = await fetch(`${BASE_URL}/api/holds`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: sessionACookie },
      body: JSON.stringify({ screeningId: testScreeningId, seatIds: ["SEAT_CLASSIC_A_004"] }),
    });
    assert.equal(h.status, 200);

    const badRelease = await fetch(`${BASE_URL}/api/holds/release`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: sessionBCookie },
      body: JSON.stringify({ screeningId: testScreeningId, seatIds: ["SEAT_CLASSIC_A_004"] }),
    });
    assert.equal(badRelease.status, 403);

    await fetch(`${BASE_URL}/api/holds/release`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: sessionACookie },
      body: JSON.stringify({ screeningId: testScreeningId, seatIds: ["SEAT_CLASSIC_A_004"] }),
    });
  });

  it("6. Rejects price tampering & expired hold confirmation, confirms idempotently, prevents IDOR & verifies QR", async () => {
    // Acquire hold for Session A
    const h = await fetch(`${BASE_URL}/api/holds`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: sessionACookie },
      body: JSON.stringify({
        screeningId: testScreeningId,
        seatIds: ["SEAT_ROYAL_R2_002", "SEAT_PRIME_F_004"],
      }),
    });
    assert.equal(h.status, 200);

    // Price tampering attempt (strict Zod rejects client-supplied price/total)
    const tamperRes = await fetch(`${BASE_URL}/api/bookings`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: sessionACookie },
      body: JSON.stringify({
        screeningId: testScreeningId,
        seatIds: ["SEAT_ROYAL_R2_002", "SEAT_PRIME_F_004"],
        customerName: "Aarav Mehta",
        customerEmail: "aarav@example.com",
        customerPhone: "+919876543210",
        guestCount: 2,
        totalPaise: 100,
        idempotencyKey: `tamper-${crypto.randomUUID()}`,
      }),
    });
    assert.equal(tamperRes.status, 400);

    // Valid confirmation with idempotency key
    const idemKey = `confirm-${crypto.randomUUID()}`;
    const confirmRes = await fetch(`${BASE_URL}/api/bookings`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: sessionACookie },
      body: JSON.stringify({
        screeningId: testScreeningId,
        seatIds: ["SEAT_ROYAL_R2_002", "SEAT_PRIME_F_004"],
        customerName: "Aarav Mehta",
        customerEmail: "aarav@example.com",
        customerPhone: "+919876543210",
        guestCount: 2,
        idempotencyKey: idemKey,
      }),
    });
    assert.equal(confirmRes.status, 201);
    const confirmData = await confirmRes.json();
    assert.equal(confirmData.booking.totalPaise, 79900 + 39900);
    assert.equal(confirmData.booking.feePaise, 0);
    assert.equal(confirmData.booking.tickets.length, 2);
    assert.ok(confirmData.emailDelivery?.status);

    // Duplicate confirmation with same idempotencyKey returns replay (200)
    const replayRes = await fetch(`${BASE_URL}/api/bookings`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: sessionACookie },
      body: JSON.stringify({
        screeningId: testScreeningId,
        seatIds: ["SEAT_ROYAL_R2_002", "SEAT_PRIME_F_004"],
        customerName: "Aarav Mehta",
        customerEmail: "aarav@example.com",
        customerPhone: "+919876543210",
        guestCount: 2,
        idempotencyKey: idemKey,
      }),
    });
    assert.equal(replayRes.status, 200);
    const replayData = await replayRes.json();
    assert.equal(replayData.idempotentReplay, true);
    assert.equal(replayData.booking.bookingRef, confirmData.booking.bookingRef);
    assert.equal(replayData.emailDelivery?.status, "SKIPPED_DUPLICATE");

    // Invalid phone format is rejected by server-side Zod validation (400)
    const badPhoneRes = await fetch(`${BASE_URL}/api/bookings`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: sessionACookie },
      body: JSON.stringify({
        screeningId: testScreeningId,
        seatIds: ["SEAT_ROYAL_R2_002"],
        customerName: "Bad Phone",
        customerEmail: "bad@example.com",
        customerPhone: "123",
        guestCount: 1,
        idempotencyKey: `idem-bad-${Date.now()}`,
      }),
    });
    assert.equal(badPhoneRes.status, 400);

    // Double-booking prevention for Session B
    const dblRes = await fetch(`${BASE_URL}/api/holds`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: sessionBCookie },
      body: JSON.stringify({ screeningId: testScreeningId, seatIds: ["SEAT_ROYAL_R2_002"] }),
    });
    assert.equal(dblRes.status, 409);

    // Booking retrieval IDOR check: Session B cannot read Session A's booking
    const idorRes = await fetch(
      `${BASE_URL}/api/bookings/${encodeURIComponent(confirmData.booking.bookingRef)}`,
      { headers: { Cookie: sessionBCookie } }
    );
    assert.equal(idorRes.status, 403);

    // Session A can retrieve its own booking
    const ownerRes = await fetch(
      `${BASE_URL}/api/bookings/${encodeURIComponent(confirmData.booking.bookingRef)}`,
      { headers: { Cookie: sessionACookie } }
    );
    assert.equal(ownerRes.status, 200);

    // QR verification endpoint returns non-PII movie/seat details
    const qrToken = confirmData.booking.tickets[0].verificationToken;
    const verifyRes = await fetch(`${BASE_URL}/api/tickets/verify?token=${qrToken}`);
    assert.equal(verifyRes.status, 200);
    const verifyData = await verifyRes.json();
    assert.equal(verifyData.valid, true);
    assert.equal(verifyData.ticket.bookingRef, confirmData.booking.bookingRef);
    assert.equal("customerEmail" in verifyData.ticket, false);

    // Expired hold confirmation test
    await fetch(`${BASE_URL}/api/holds`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: sessionBCookie },
      body: JSON.stringify({ screeningId: testScreeningId, seatIds: ["SEAT_CLASSIC_A_006"] }),
    });
    await prisma.seatHold.updateMany({
      where: { screeningId: testScreeningId, seatId: "SEAT_CLASSIC_A_006" },
      data: { expiresAt: new Date(Date.now() - 5000) },
    });
    const expConfirm = await fetch(`${BASE_URL}/api/bookings`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: sessionBCookie },
      body: JSON.stringify({
        screeningId: testScreeningId,
        seatIds: ["SEAT_CLASSIC_A_006"],
        customerName: "Late User",
        customerEmail: "late@example.com",
        customerPhone: "+919876543211",
        guestCount: 1,
        idempotencyKey: `exp-${crypto.randomUUID()}`,
      }),
    });
    assert.equal(expConfirm.status, 409);
  });
});
