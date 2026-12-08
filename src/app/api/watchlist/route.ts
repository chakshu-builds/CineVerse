import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { resolveUserSession } from "@/lib/server/auth";
import { prisma } from "@/lib/server/prisma";
import { verifySameOrigin } from "@/lib/server/session";

const WatchlistUpsertSchema = z.object({
  movieId: z.string().min(1).max(64),
  notifyMe: z.boolean().optional().default(true),
});

export async function GET(req: NextRequest) {
  const resolved = await resolveUserSession(req);
  if (!resolved) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  const items = await prisma.watchlistItem.findMany({
    where: { userId: resolved.user.id },
    include: {
      movie: {
        select: {
          id: true,
          slug: true,
          title: true,
          tagline: true,
          genre: true,
          availability: true,
          backdropSrc: true,
          cardSrc: true,
          languages: true,
        },
      },
    },
    orderBy: { createdAt: "desc" },
  });

  return NextResponse.json({ items });
}

export async function POST(req: NextRequest) {
  if (!verifySameOrigin(req)) {
    return NextResponse.json({ error: "Invalid origin." }, { status: 403 });
  }
  const resolved = await resolveUserSession(req);
  if (!resolved) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  try {
    const body = await req.json();
    const parsed = WatchlistUpsertSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid watchlist request." }, { status: 400 });
    }

    const movie = await prisma.movie.findUnique({
      where: { id: parsed.data.movieId },
      select: { id: true, isActive: true },
    });
    if (!movie || !movie.isActive) {
      return NextResponse.json({ error: "Movie not found." }, { status: 404 });
    }

    const item = await prisma.watchlistItem.upsert({
      where: {
        userId_movieId: {
          userId: resolved.user.id,
          movieId: movie.id,
        },
      },
      update: { notifyMe: parsed.data.notifyMe },
      create: {
        userId: resolved.user.id,
        movieId: movie.id,
        notifyMe: parsed.data.notifyMe,
      },
    });

    return NextResponse.json({ item }, { status: 200 });
  } catch {
    return NextResponse.json(
      { error: "Unable to update watchlist." },
      { status: 500 }
    );
  }
}

export async function DELETE(req: NextRequest) {
  if (!verifySameOrigin(req)) {
    return NextResponse.json({ error: "Invalid origin." }, { status: 403 });
  }
  const resolved = await resolveUserSession(req);
  if (!resolved) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  const movieId = req.nextUrl.searchParams.get("movieId");
  if (!movieId) {
    return NextResponse.json({ error: "movieId is required." }, { status: 400 });
  }

  await prisma.watchlistItem.deleteMany({
    where: {
      userId: resolved.user.id,
      movieId,
    },
  });

  return NextResponse.json({ ok: true });
}
