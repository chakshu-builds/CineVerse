import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/server/prisma";
import { checkRateLimit } from "@/lib/server/rateLimit";

export async function GET(req: NextRequest) {
  const rl = checkRateLimit(req, "movies:get", 120, 60_000);
  if (!rl.allowed) {
    return NextResponse.json({ error: "Too many requests." }, { status: 429 });
  }

  try {
    const movies = await prisma.movie.findMany({
      where: { isActive: true },
      orderBy: { createdAt: "asc" },
      select: {
        id: true,
        slug: true,
        title: true,
        tagline: true,
        subtitle: true,
        description: true,
        genre: true,
        availability: true,
        backdropSrc: true,
        cardSrc: true,
        hlsStreamSrc: true,
        languages: true,
      },
    });
    return NextResponse.json({ movies });
  } catch {
    return NextResponse.json(
      { error: "Unable to load movie catalogue." },
      { status: 500 }
    );
  }
}
