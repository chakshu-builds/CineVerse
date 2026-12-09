import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  associateGuestSessionWithUser,
  attachAuthCookie,
  createUserSession,
  verifyPassword,
} from "@/lib/server/auth";
import { prisma } from "@/lib/server/prisma";
import { checkDistributedRateLimit, readJsonWithLimit } from "@/lib/server/rateLimit";
import { verifySameOrigin } from "@/lib/server/session";

const LoginSchema = z.object({
  email: z.string().trim().email().max(120),
  password: z.string().min(1).max(128),
});

// Precomputed dummy hash so non-existent users still incur bcrypt comparison timing
const DUMMY_HASH =
  "$2b$12$C6UzMDM.H6dfI/f/IKxGhu5B5f9vX6r2A4pE9xE0W5H5oQ8xP5e8K";

export async function POST(req: NextRequest) {
  if (!verifySameOrigin(req)) {
    return NextResponse.json({ error: "Invalid origin." }, { status: 403 });
  }
  const rl = await checkDistributedRateLimit(req, "auth:login", 15, 15 * 60_000);
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many login attempts. Please wait a few minutes." },
      { status: 429 }
    );
  }

  try {
    const bodyResult = await readJsonWithLimit(req, 16_384);
    if (!bodyResult.ok) return bodyResult.response;
    const body = bodyResult.data;
    const parsed = LoginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid email or password." },
        { status: 400 }
      );
    }

    const email = parsed.data.email.toLowerCase();
    const user = await prisma.user.findUnique({ where: { email } });

    const passwordMatches = user?.passwordHash
      ? await verifyPassword(parsed.data.password, user.passwordHash)
      : await verifyPassword(parsed.data.password, DUMMY_HASH).then(() => false);

    if (!user || !passwordMatches) {
      return NextResponse.json(
        { error: "Invalid email or password." },
        { status: 401 }
      );
    }

    if (user.status === "SUSPENDED") {
      return NextResponse.json(
        { error: "This account has been suspended. Contact an administrator." },
        { status: 403 }
      );
    }

    const { rawToken } = await createUserSession(user.id, req);
    const { linkedBookings } = await associateGuestSessionWithUser(req, user.id);

    await prisma.auditLog.create({
      data: {
        eventType: "USER_LOGIN",
        metadataJson: { userId: user.id, linkedBookings },
      },
    });

    const res = NextResponse.json({
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        emailVerified: user.emailVerified,
        phone: user.phone,
        createdAt: user.createdAt,
      },
      linkedBookings,
    });
    attachAuthCookie(res, rawToken);
    return res;
  } catch {
    return NextResponse.json(
      { error: "Unable to sign in right now." },
      { status: 500 }
    );
  }
}
