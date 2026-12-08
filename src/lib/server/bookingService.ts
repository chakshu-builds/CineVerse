import crypto from "node:crypto";
import { Prisma, PrismaClient } from "@prisma/client";
import { prisma as defaultPrisma } from "./prisma";
import { generateOpaqueToken, hashToken } from "./session";

export class BookingError extends Error {
  status: number;
  code: string;
  details?: Record<string, unknown>;

  constructor(
    message: string,
    status = 400,
    code = "BOOKING_ERROR",
    details?: Record<string, unknown>
  ) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export function getHoldDurationMs(): number {
  const mins = Number(process.env.CINEVERSE_HOLD_MINUTES ?? "5");
  return Math.max(1, Number.isFinite(mins) ? mins : 5) * 60 * 1000;
}

export function getDemoFeePaise(): number {
  const fee = Number(process.env.CINEVERSE_DEMO_FEE_PAISE ?? "2900");
  return Math.max(0, Number.isFinite(fee) ? Math.round(fee) : 2900);
}

async function getLiveCinemaSettings(tx: Prisma.TransactionClient) {
  const s = await tx.cinemaSettings.findUnique({ where: { id: "default" } });
  return {
    holdMs: s ? s.holdDurationMinutes * 60 * 1000 : getHoldDurationMs(),
    feePaise: s ? s.demoFeePaise : getDemoFeePaise(),
    maxSeats: s ? s.maxSeatsPerBooking : 10,
  };
}

async function runAtomicTx<T>(
  client: PrismaClient,
  fn: (tx: Prisma.TransactionClient) => Promise<T>
): Promise<T> {
  try {
    return await client.$transaction(fn, { maxWait: 10_000, timeout: 15_000 });
  } catch (err) {
    const code = (err as { code?: string })?.code;
    if (code === "P2034" || code === "P2002") {
      throw new BookingError(
        "One or more selected seats were just reserved by another guest.",
        409,
        "SEAT_UNAVAILABLE"
      );
    }
    throw err;
  }
}

export async function releaseExpiredHolds(
  tx: Prisma.TransactionClient,
  screeningId?: string,
  now = new Date()
): Promise<number> {
  const whereClause: Prisma.SeatHoldWhereInput = {
    expiresAt: { lte: now },
    ...(screeningId ? { screeningId } : {}),
  };

  const expired = await tx.seatHold.findMany({
    where: whereClause,
    select: { id: true, screeningSeatId: true, screeningId: true, seatId: true },
  });

  if (expired.length === 0) return 0;

  const holdIds = expired.map((h) => h.id);
  const screeningSeatIds = expired.map((h) => h.screeningSeatId);

  await tx.seatHold.deleteMany({ where: { id: { in: holdIds } } });
  await tx.screeningSeat.updateMany({
    where: {
      id: { in: screeningSeatIds },
      status: "HELD",
    },
    data: { status: "AVAILABLE" },
  });

  await tx.auditLog.create({
    data: {
      eventType: "HOLD_EXPIRED",
      screeningId: screeningId ?? expired[0].screeningId,
      seatIds: expired.map((h) => h.seatId),
      metadataJson: { releasedCount: expired.length },
    },
  });

  return expired.length;
}

export async function getScreeningAvailability(
  screeningId: string,
  guestSessionId?: string,
  client: PrismaClient = defaultPrisma
) {
  await client.$transaction(async (tx) => {
    await releaseExpiredHolds(tx, screeningId);
  });

  const screening = await client.screening.findUnique({
    where: { id: screeningId },
    include: {
      movie: true,
      auditorium: true,
      screeningSeats: {
        include: {
          seat: true,
          activeHold: true,
        },
        orderBy: [{ seat: { row: "asc" } }, { seat: { seatNumber: "asc" } }],
      },
    },
  });

  if (!screening) {
    throw new BookingError("Screening not found.", 404, "SCREENING_NOT_FOUND");
  }

  let myHoldExpiresAt: string | null = null;
  const seats = screening.screeningSeats.map((ss) => {
    const heldByMe = Boolean(
      guestSessionId &&
        ss.status === "HELD" &&
        ss.activeHold?.guestSessionId === guestSessionId
    );
    if (heldByMe && ss.activeHold) {
      const iso = ss.activeHold.expiresAt.toISOString();
      if (!myHoldExpiresAt || iso < myHoldExpiresAt) {
        myHoldExpiresAt = iso;
      }
    }
    return {
      screeningSeatId: ss.id,
      seatId: ss.seatId,
      meshName: ss.seat.meshName,
      displayCode: ss.seat.displayCode,
      row: ss.seat.row,
      seatNumber: ss.seat.seatNumber,
      detailedCategory: ss.seat.detailedCategory,
      deck: ss.seat.deck,
      sofaPairLabel: ss.seat.sofaPairLabel,
      pricePaise: ss.pricePaise,
      status: ss.status,
      heldByMe,
      holdExpiresAt: heldByMe && ss.activeHold ? ss.activeHold.expiresAt.toISOString() : null,
    };
  });

  return {
    screening: {
      id: screening.id,
      movieId: screening.movieId,
      movieTitle: screening.movie.title,
      hlsStreamSrc: screening.movie.hlsStreamSrc,
      auditoriumId: screening.auditoriumId,
      auditoriumName: screening.auditorium.name,
      chain: screening.auditorium.chain,
      screeningDate: screening.screeningDate,
      showtime: screening.showtime,
      language: screening.language,
      isDemo: screening.isDemo,
    },
    holdDurationSeconds: Math.round(getHoldDurationMs() / 1000),
    feePaise: getDemoFeePaise(),
    myHoldExpiresAt,
    seats,
  };
}

export async function acquireSeatHolds(
  params: {
    screeningId: string;
    seatIds: string[];
    guestSessionId: string;
    holdDurationMs?: number;
  },
  client: PrismaClient = defaultPrisma
) {
  const uniqueSeatIds = Array.from(new Set(params.seatIds));
  if (uniqueSeatIds.length === 0 || uniqueSeatIds.length > 10) {
    throw new BookingError(
      "Select between 1 and 10 seats per reservation.",
      400,
      "INVALID_SEAT_COUNT"
    );
  }

  return runAtomicTx(client, async (tx) => {
    const now = new Date();
    await releaseExpiredHolds(tx, params.screeningId, now);

    const screening = await tx.screening.findUnique({
      where: { id: params.screeningId },
    });
    if (!screening || screening.status !== "ACTIVE") {
      throw new BookingError("Screening is not active.", 404, "SCREENING_INACTIVE");
    }

    const screeningSeats = await tx.screeningSeat.findMany({
      where: {
        screeningId: params.screeningId,
        seatId: { in: uniqueSeatIds },
      },
      include: {
        activeHold: true,
        seat: true,
      },
    });

    if (screeningSeats.length !== uniqueSeatIds.length) {
      throw new BookingError("One or more seats do not exist.", 404, "SEAT_NOT_FOUND");
    }

    const conflicts = screeningSeats.filter(
      (ss) =>
        ss.status === "BOOKED" ||
        (ss.status === "HELD" &&
          ss.activeHold &&
          ss.activeHold.guestSessionId !== params.guestSessionId)
    );

    if (conflicts.length > 0) {
      throw new BookingError(
        `Seats unavailable: ${conflicts.map((c) => c.seat.displayCode).join(", ")}`,
        409,
        "SEAT_UNAVAILABLE",
        { conflictSeatIds: conflicts.map((c) => c.seatId) }
      );
    }

    const liveSettings = await getLiveCinemaSettings(tx);
    const effectiveHoldMs = params.holdDurationMs ?? liveSettings.holdMs;
    const expiresAt = new Date(now.getTime() + effectiveHoldMs);

    for (const ss of screeningSeats) {
      if (ss.activeHold && ss.activeHold.guestSessionId === params.guestSessionId) {
        await tx.seatHold.update({
          where: { id: ss.activeHold.id },
          data: { expiresAt },
        });
      } else {
        const claimed = await tx.screeningSeat.updateMany({
          where: { id: ss.id, status: "AVAILABLE" },
          data: { status: "HELD" },
        });
        if (claimed.count === 0) {
          throw new BookingError(
            `Seat ${ss.seat.displayCode} was just held by another guest.`,
            409,
            "SEAT_UNAVAILABLE",
            { conflictSeatIds: [ss.seatId] }
          );
        }
        await tx.seatHold.create({
          data: {
            screeningId: params.screeningId,
            screeningSeatId: ss.id,
            seatId: ss.seatId,
            guestSessionId: params.guestSessionId,
            expiresAt,
          },
        });
      }
    }

    await tx.auditLog.create({
      data: {
        eventType: "SEAT_HELD",
        actorSessionId: params.guestSessionId,
        screeningId: params.screeningId,
        seatIds: uniqueSeatIds,
        metadataJson: { expiresAt: expiresAt.toISOString() },
      },
    });

    const subtotalPaise = screeningSeats.reduce((acc, ss) => acc + ss.pricePaise, 0);
    return {
      screeningId: params.screeningId,
      heldSeatIds: uniqueSeatIds,
      expiresAt: expiresAt.toISOString(),
      subtotalPaise,
      feePaise: getDemoFeePaise(),
      totalPaise: subtotalPaise + getDemoFeePaise(),
    };
  });
}

export async function releaseSeatHolds(
  params: {
    screeningId: string;
    seatIds: string[];
    guestSessionId: string;
  },
  client: PrismaClient = defaultPrisma
) {
  const uniqueSeatIds = Array.from(new Set(params.seatIds));
  if (uniqueSeatIds.length === 0) {
    return { releasedSeatIds: [] };
  }

  return runAtomicTx(client, async (tx) => {
    const now = new Date();
    await releaseExpiredHolds(tx, params.screeningId, now);

    const holds = await tx.seatHold.findMany({
      where: {
        screeningId: params.screeningId,
        seatId: { in: uniqueSeatIds },
      },
    });

    const unauthorized = holds.filter((h) => h.guestSessionId !== params.guestSessionId);
    if (unauthorized.length > 0) {
      throw new BookingError(
        "Unauthorized: cannot release holds owned by another session.",
        403,
        "UNAUTHORIZED_HOLD_RELEASE"
      );
    }

    if (holds.length === 0) {
      return { releasedSeatIds: [] };
    }

    await tx.seatHold.deleteMany({
      where: { id: { in: holds.map((h) => h.id) } },
    });

    await tx.screeningSeat.updateMany({
      where: {
        id: { in: holds.map((h) => h.screeningSeatId) },
        status: "HELD",
      },
      data: { status: "AVAILABLE" },
    });

    await tx.auditLog.create({
      data: {
        eventType: "HOLD_RELEASED",
        actorSessionId: params.guestSessionId,
        screeningId: params.screeningId,
        seatIds: holds.map((h) => h.seatId),
      },
    });

    return { releasedSeatIds: holds.map((h) => h.seatId) };
  });
}

export async function confirmBooking(
  params: {
    screeningId: string;
    seatIds: string[];
    guestSessionId: string;
    userId?: string | null;
    customerName: string;
    customerEmail: string;
    customerPhone?: string | null;
    guestCount: number;
    idempotencyKey: string;
  },
  client: PrismaClient = defaultPrisma
) {
  const uniqueSeatIds = Array.from(new Set(params.seatIds));
  if (uniqueSeatIds.length === 0 || uniqueSeatIds.length > 10) {
    throw new BookingError("Invalid seat count.", 400, "INVALID_SEAT_COUNT");
  }

  // Idempotency replay check before starting a write transaction
  const existing = await client.booking.findUnique({
    where: { idempotencyKey: params.idempotencyKey },
    include: {
      screening: { include: { movie: true, auditorium: true } },
      items: true,
      tickets: true,
    },
  });

  if (existing) {
    if (existing.guestSessionId !== params.guestSessionId) {
      throw new BookingError(
        "Idempotency key belongs to another session.",
        409,
        "IDEMPOTENCY_CONFLICT"
      );
    }
    return {
      booking: existing,
      idempotentReplay: true,
      rawAccessToken: null,
    };
  }

  return runAtomicTx(client, async (tx) => {
    const now = new Date();
    await releaseExpiredHolds(tx, params.screeningId, now);

    const screening = await tx.screening.findUnique({
      where: { id: params.screeningId },
      include: { movie: true, auditorium: true },
    });
    if (!screening || screening.status !== "ACTIVE") {
      throw new BookingError("Screening is not active.", 404, "SCREENING_INACTIVE");
    }

    const screeningSeats = await tx.screeningSeat.findMany({
      where: {
        screeningId: params.screeningId,
        seatId: { in: uniqueSeatIds },
      },
      include: {
        seat: true,
        activeHold: true,
      },
    });

    if (screeningSeats.length !== uniqueSeatIds.length) {
      throw new BookingError("One or more seats do not exist.", 404, "SEAT_NOT_FOUND");
    }

    for (const ss of screeningSeats) {
      if (ss.status === "BOOKED") {
        throw new BookingError(
          `Seat ${ss.seat.displayCode} is already booked.`,
          409,
          "ALREADY_BOOKED"
        );
      }
      if (
        !ss.activeHold ||
        ss.activeHold.guestSessionId !== params.guestSessionId ||
        ss.activeHold.expiresAt <= now
      ) {
        throw new BookingError(
          `Hold for seat ${ss.seat.displayCode} is missing or expired. Please re-select seats.`,
          409,
          "HOLD_EXPIRED_OR_INVALID"
        );
      }
    }

    const liveSettings = await getLiveCinemaSettings(tx);
    const subtotalPaise = screeningSeats.reduce((sum, ss) => sum + ss.pricePaise, 0);
    const feePaise = liveSettings.feePaise;
    const totalPaise = subtotalPaise + feePaise;

    const bookingRef = `CV-DEMO-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;
    const rawAccessToken = generateOpaqueToken(24);
    const accessTokenHash = hashToken(rawAccessToken);

    // Mark screening seats BOOKED & clear their SeatHold rows atomically
    await tx.screeningSeat.updateMany({
      where: { id: { in: screeningSeats.map((s) => s.id) } },
      data: { status: "BOOKED" },
    });

    await tx.seatHold.deleteMany({
      where: { screeningSeatId: { in: screeningSeats.map((s) => s.id) } },
    });

    const booking = await tx.booking.create({
      data: {
        bookingRef,
        accessTokenHash,
        idempotencyKey: params.idempotencyKey,
        screeningId: params.screeningId,
        guestSessionId: params.guestSessionId,
        userId: params.userId ?? null,
        customerName: params.customerName.trim(),
        customerEmail: params.customerEmail.trim().toLowerCase(),
        customerPhone: params.customerPhone?.trim() || null,
        guestCount: params.guestCount,
        subtotalPaise,
        feePaise,
        totalPaise,
        status: "CONFIRMED",
        isDemo: screening.isDemo,
        items: {
          create: screeningSeats.map((ss) => ({
            screeningSeatId: ss.id,
            seatId: ss.seatId,
            seatCode: ss.seat.displayCode,
            category: ss.seat.detailedCategory,
            pricePaise: ss.pricePaise,
          })),
        },
      },
      include: {
        items: true,
        screening: { include: { movie: true, auditorium: true } },
      },
    });

    // Generate individual Ticket credentials with opaque 32-byte QR verification tokens (zero PII)
    const tickets = [];
    for (const item of booking.items) {
      const verificationToken = generateOpaqueToken(32);
      const ticketCode = `TCK-${crypto.randomBytes(3).toString("hex").toUpperCase()}`;
      const ticket = await tx.ticket.create({
        data: {
          bookingId: booking.id,
          bookingItemId: item.id,
          ticketCode,
          verificationToken,
          seatCode: item.seatCode,
          category: item.category,
        },
      });
      tickets.push(ticket);
    }

    await tx.auditLog.create({
      data: {
        eventType: "BOOKING_CONFIRMED",
        actorSessionId: params.guestSessionId,
        screeningId: params.screeningId,
        bookingId: booking.id,
        seatIds: uniqueSeatIds,
        metadataJson: {
          bookingRef,
          totalPaise,
          ticketCount: tickets.length,
        },
      },
    });

    return {
      booking: { ...booking, tickets },
      idempotentReplay: false,
      rawAccessToken,
    };
  });
}

export async function verifyTicketByToken(
  verificationToken: string,
  client: PrismaClient = defaultPrisma
) {
  const ticket = await client.ticket.findUnique({
    where: { verificationToken },
    include: {
      booking: {
        include: {
          screening: {
            include: { movie: true, auditorium: true },
          },
        },
      },
    },
  });

  if (
    !ticket ||
    ticket.booking.status !== "CONFIRMED" ||
    ticket.status === "CANCELLED"
  ) {
    return { valid: false as const };
  }

  return {
    valid: true as const,
    ticket: {
      ticketCode: ticket.ticketCode,
      seatCode: ticket.seatCode,
      category: ticket.category,
      bookingRef: ticket.booking.bookingRef,
      isDemo: ticket.booking.isDemo,
      movieTitle: ticket.booking.screening.movie.title,
      screeningDate: ticket.booking.screening.screeningDate,
      showtime: ticket.booking.screening.showtime,
      language: ticket.booking.screening.language,
      auditoriumName: ticket.booking.screening.auditorium.name,
      guestCount: ticket.booking.guestCount,
      checkedInAt: ticket.checkedInAt?.toISOString() ?? null,
    },
  };
}
