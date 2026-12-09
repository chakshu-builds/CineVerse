import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import QRCode from "qrcode";
import { BookingError, confirmBooking } from "@/lib/server/bookingService";
import { sendBookingConfirmationEmail } from "@/lib/server/email";
import { prisma } from "@/lib/server/prisma";
import { checkRateLimit } from "@/lib/server/rateLimit";
import { resolveUserSession } from "@/lib/server/auth";
import { resolveGuestSession, verifySameOrigin } from "@/lib/server/session";

const ConfirmBookingSchema = z
  .object({
    screeningId: z.string().min(1).max(64),
    seatIds: z.array(z.string().min(1).max(64)).min(1).max(10),
    customerName: z.string().trim().min(2, "Full name is required").max(80),
    customerEmail: z.string().trim().email("Valid email address is required").max(120),
    customerPhone: z
      .string()
      .trim()
      .transform((v) => v.replace(/[\s()-]/g, ""))
      .refine((v) => /^\+91[6-9]\d{9}$/.test(v) || /^\+\d{8,15}$/.test(v), {
        message: "Valid mobile number with country code (e.g. +919876543210) is required",
      }),
    guestCount: z.number().int().min(1).max(10),
    idempotencyKey: z.string().min(8).max(128),
  })
  .strict(); // Reject unexpected fields such as client-supplied price or total!

export async function GET(req: NextRequest) {
  const rl = checkRateLimit(req, "bookings:list", 60, 60_000);
  if (!rl.allowed) {
    return NextResponse.json({ error: "Too many requests." }, { status: 429 });
  }

  const [resolvedGuest, resolvedUser] = await Promise.all([
    resolveGuestSession(req),
    resolveUserSession(req),
  ]);
  if (!resolvedGuest && !resolvedUser) {
    return NextResponse.json({ bookings: [] });
  }

  const orConditions = [];
  if (resolvedGuest) {
    orConditions.push({ guestSessionId: resolvedGuest.session.id });
  }
  if (resolvedUser) {
    orConditions.push({ userId: resolvedUser.user.id });
  }

  const bookings = await prisma.booking.findMany({
    where: { OR: orConditions },
    include: {
      screening: { include: { movie: true, auditorium: true } },
      items: true,
      tickets: true,
    },
    orderBy: { createdAt: "desc" },
  });

  return NextResponse.json({
    bookings: bookings.map((b) => ({
      bookingRef: b.bookingRef,
      movieId: b.screening.movieId,
      movieTitle: b.screening.movie.title,
      auditoriumName: b.screening.auditorium.name,
      screeningDate: b.screening.screeningDate,
      showtime: b.screening.showtime,
      language: b.screening.language,
      guestCount: b.guestCount,
      subtotalPaise: b.subtotalPaise,
      feePaise: b.feePaise,
      totalPaise: b.totalPaise,
      status: b.status,
      isDemo: b.isDemo,
      confirmedAt: b.confirmedAt.toISOString(),
      items: b.items,
      tickets: b.tickets,
    })),
  });
}

export async function POST(req: NextRequest) {
  if (!verifySameOrigin(req)) {
    return NextResponse.json({ error: "Invalid origin." }, { status: 403 });
  }
  const rl = checkRateLimit(req, "bookings:post", 25, 60_000);
  if (!rl.allowed) {
    return NextResponse.json({ error: "Too many requests." }, { status: 429 });
  }

  try {
    const [resolved, resolvedUser] = await Promise.all([
      resolveGuestSession(req),
      resolveUserSession(req),
    ]);
    if (!resolved) {
      return NextResponse.json(
        { error: "No active seat hold session found. Please select seats again." },
        { status: 401 }
      );
    }

    const body = await req.json();
    const parsed = ConfirmBookingSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid booking details.", issues: parsed.error.issues },
        { status: 400 }
      );
    }

    const result = await confirmBooking({
      screeningId: parsed.data.screeningId,
      seatIds: parsed.data.seatIds,
      guestSessionId: resolved.session.id,
      userId: resolvedUser?.user.id ?? null,
      customerName: parsed.data.customerName,
      customerEmail: parsed.data.customerEmail,
      customerPhone: parsed.data.customerPhone,
      guestCount: parsed.data.guestCount,
      idempotencyKey: parsed.data.idempotencyKey,
    });

    const origin = req.nextUrl.origin;
    const ticketsWithQr = await Promise.all(
      result.booking.tickets.map(async (t) => {
        const verifyUrl = `${origin}/api/tickets/verify?token=${t.verificationToken}`;
        const qrDataUrl = await QRCode.toDataURL(verifyUrl, {
          width: 240,
          margin: 1,
          color: { dark: "#0D090B", light: "#F7F3EE" },
        });
        return {
          id: t.id,
          ticketCode: t.ticketCode,
          verificationToken: t.verificationToken,
          seatCode: t.seatCode,
          category: t.category,
          qrDataUrl,
        };
      })
    );

    let emailDelivery: { status: string; error?: string } = {
      status: "SKIPPED_DUPLICATE",
    };

    if (!result.idempotentReplay) {
      const firstVerifyUrl = result.booking.tickets[0]
        ? `${origin}/api/tickets/verify?token=${result.booking.tickets[0].verificationToken}`
        : `${origin}/ticket/${result.booking.bookingRef}`;

      const dispatch = await sendBookingConfirmationEmail({
        bookingId: result.booking.id,
        bookingRef: result.booking.bookingRef,
        customerName: result.booking.customerName,
        customerEmail: result.booking.customerEmail,
        movieTitle: result.booking.screening.movie.title,
        auditoriumName: result.booking.screening.auditorium.name,
        screeningDate: result.booking.screening.screeningDate,
        showtime: result.booking.screening.showtime,
        language: result.booking.screening.language,
        guestCount: result.booking.guestCount,
        totalPaise: result.booking.totalPaise,
        items: result.booking.items.map((i) => ({
          seatCode: i.seatCode,
          category: i.category,
        })),
        verificationUrl: firstVerifyUrl,
      });
      emailDelivery = {
        status: dispatch.status,
        ...(dispatch.error ? { error: dispatch.error } : {}),
      };
    }

    return NextResponse.json(
      {
        idempotentReplay: result.idempotentReplay,
        accessToken: result.rawAccessToken,
        emailDelivery,
        booking: {
          bookingRef: result.booking.bookingRef,
          movieId: result.booking.screening.movieId,
          movieTitle: result.booking.screening.movie.title,
          auditoriumName: result.booking.screening.auditorium.name,
          screeningDate: result.booking.screening.screeningDate,
          showtime: result.booking.screening.showtime,
          language: result.booking.screening.language,
          customerName: result.booking.customerName,
          customerEmail: result.booking.customerEmail,
          guestCount: result.booking.guestCount,
          subtotalPaise: result.booking.subtotalPaise,
          feePaise: result.booking.feePaise,
          totalPaise: result.booking.totalPaise,
          status: result.booking.status,
          isDemo: result.booking.isDemo,
          confirmedAt: result.booking.confirmedAt.toISOString(),
          items: result.booking.items,
          tickets: ticketsWithQr,
        },
      },
      { status: result.idempotentReplay ? 200 : 201 }
    );
  } catch (err) {
    if (err instanceof BookingError) {
      return NextResponse.json(
        { error: err.message, code: err.code },
        { status: err.status }
      );
    }
    return NextResponse.json(
      { error: "Unable to confirm demo reservation." },
      { status: 500 }
    );
  }
}
