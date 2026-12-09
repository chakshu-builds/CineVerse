import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/server/prisma";
import { checkRateLimit } from "@/lib/server/rateLimit";

const QuerySchema = z.object({
  movieId: z.string().min(1).max(64).optional(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
});

export async function GET(req: NextRequest) {
  const rl = checkRateLimit(req, "screenings:get", 120, 60_000);
  if (!rl.allowed) {
    return NextResponse.json({ error: "Too many requests." }, { status: 429 });
  }

  const parsed = QuerySchema.safeParse({
    movieId: req.nextUrl.searchParams.get("movieId") ?? undefined,
    date: req.nextUrl.searchParams.get("date") ?? undefined,
  });

  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid screening query parameters." },
      { status: 400 }
    );
  }

  try {
    const screenings = await prisma.screening.findMany({
      where: {
        status: "ACTIVE",
        ...(parsed.data.movieId ? { movieId: parsed.data.movieId } : {}),
        ...(parsed.data.date ? { screeningDate: parsed.data.date } : {}),
      },
      include: {
        movie: {
          select: {
            id: true,
            title: true,
            availability: true,
            hlsStreamSrc: true,
            languages: true,
          },
        },
        auditorium: {
          select: {
            id: true,
            name: true,
            chain: true,
            experience: true,
            totalSeats: true,
          },
        },
        _count: {
          select: {
            screeningSeats: {
              where: { status: "AVAILABLE" },
            },
          },
        },
      },
      orderBy: [{ screeningDate: "asc" }, { showtime: "asc" }],
    });

    return NextResponse.json({
      screenings: screenings.map((s) => ({
        id: s.id,
        movieId: s.movieId,
        movieTitle: s.movie.title,
        movieAvailability: s.movie.availability,
        hlsStreamSrc: s.movie.hlsStreamSrc,
        availableLanguages: s.movie.languages,
        auditoriumId: s.auditorium.id,
        auditoriumName: s.auditorium.name,
        chain: s.auditorium.chain,
        experience: s.auditorium.experience,
        totalSeats: s.auditorium.totalSeats,
        availableSeats: s._count.screeningSeats,
        screeningDate: s.screeningDate,
        showtime: s.showtime,
        language: s.language,
        format: s.format,
        isDemo: s.isDemo,
        pricingPaise: s.pricingPaiseJson,
      })),
    });
  } catch {
    return NextResponse.json(
      { error: "Unable to load screenings." },
      { status: 500 }
    );
  }
}
