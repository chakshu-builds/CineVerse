import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/server/prisma";
import {
  getClientIp,
  isSafeMediaUrl,
  recordAdminAudit,
  requireAdminPermission,
} from "@/lib/server/rbac";
import { verifySameOrigin } from "@/lib/server/session";

const safeUrlSchema = z
  .string()
  .trim()
  .min(1)
  .max(500)
  .refine(isSafeMediaUrl, "Media URL must be a safe relative path or public HTTPS URL");

const CreateMovieSchema = z.object({
  id: z
    .string()
    .trim()
    .regex(/^[a-z0-9-]+$/, "Slug ID must be lowercase alphanumeric/hyphen")
    .min(2)
    .max(40),
  title: z.string().trim().min(1).max(120),
  tagline: z.string().trim().min(1).max(200),
  subtitle: z.string().trim().min(1).max(160),
  description: z.string().trim().min(10).max(1500),
  genre: z.string().trim().min(2).max(80),
  availability: z.enum(["now-showing", "upcoming"]).default("now-showing"),
  backdropSrc: safeUrlSchema,
  cardSrc: safeUrlSchema.optional().nullable(),
  hlsStreamSrc: safeUrlSchema,
  languages: z.array(z.string().trim().min(1).max(40)).min(1).max(10),
  isActive: z.boolean().optional().default(true),
  displayOrder: z.number().int().min(0).max(1000).optional().default(10),
  runtimeMinutes: z.number().int().min(30).max(360).optional().default(150),
});

const PatchMovieSchema = z.object({
  id: z.string().trim().min(1).max(64),
  title: z.string().trim().min(1).max(120).optional(),
  tagline: z.string().trim().min(1).max(200).optional(),
  subtitle: z.string().trim().min(1).max(160).optional(),
  description: z.string().trim().min(10).max(1500).optional(),
  genre: z.string().trim().min(2).max(80).optional(),
  availability: z.enum(["now-showing", "upcoming"]).optional(),
  backdropSrc: safeUrlSchema.optional(),
  cardSrc: safeUrlSchema.optional().nullable(),
  hlsStreamSrc: safeUrlSchema.optional(),
  languages: z.array(z.string().trim().min(1).max(40)).min(1).max(10).optional(),
  isActive: z.boolean().optional(),
  archived: z.boolean().optional(),
  displayOrder: z.number().int().min(0).max(1000).optional(),
  runtimeMinutes: z.number().int().min(30).max(360).optional(),
});

export async function GET(req: NextRequest) {
  const auth = await requireAdminPermission(req, "ADMIN_DASHBOARD_VIEW");
  if (!auth.ok) return auth.response;

  const movies = await prisma.movie.findMany({
    include: {
      _count: { select: { screenings: true, watchlistItems: true } },
    },
    orderBy: [{ displayOrder: "asc" }, { createdAt: "asc" }],
  });

  return NextResponse.json({ movies });
}

export async function POST(req: NextRequest) {
  if (!verifySameOrigin(req)) {
    return NextResponse.json({ error: "Invalid origin." }, { status: 403 });
  }
  const auth = await requireAdminPermission(req, "MOVIE_MANAGE");
  if (!auth.ok) return auth.response;

  try {
    const body = await req.json();
    const parsed = CreateMovieSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid movie payload." },
        { status: 400 }
      );
    }

    const existing = await prisma.movie.findUnique({ where: { id: parsed.data.id } });
    if (existing) {
      return NextResponse.json(
        { error: "A movie with this ID already exists." },
        { status: 409 }
      );
    }

    const movie = await prisma.movie.create({
      data: {
        id: parsed.data.id,
        slug: parsed.data.id,
        title: parsed.data.title,
        tagline: parsed.data.tagline,
        subtitle: parsed.data.subtitle,
        description: parsed.data.description,
        genre: parsed.data.genre,
        availability: parsed.data.availability,
        backdropSrc: parsed.data.backdropSrc,
        cardSrc: parsed.data.cardSrc ?? parsed.data.backdropSrc,
        hlsStreamSrc: parsed.data.hlsStreamSrc,
        languages: parsed.data.languages,
        isActive: parsed.data.isActive,
        displayOrder: parsed.data.displayOrder,
        runtimeMinutes: parsed.data.runtimeMinutes,
      },
    });

    await recordAdminAudit({
      eventType: "MOVIE_CREATED",
      actorUserId: auth.user.id,
      actorRole: auth.user.role,
      targetType: "Movie",
      targetId: movie.id,
      ipAddress: getClientIp(req),
      metadata: { title: movie.title, isActive: movie.isActive },
    });

    return NextResponse.json({ movie }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "Unable to create movie." }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  if (!verifySameOrigin(req)) {
    return NextResponse.json({ error: "Invalid origin." }, { status: 403 });
  }
  const auth = await requireAdminPermission(req, "MOVIE_MANAGE");
  if (!auth.ok) return auth.response;

  try {
    const body = await req.json();
    const parsed = PatchMovieSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Invalid movie update." },
        { status: 400 }
      );
    }

    const { id, archived, ...fields } = parsed.data;
    const movie = await prisma.movie.update({
      where: { id },
      data: {
        ...fields,
        ...(archived !== undefined
          ? {
              archivedAt: archived ? new Date() : null,
              isActive: archived ? false : fields.isActive ?? true,
            }
          : {}),
      },
    });

    await recordAdminAudit({
      eventType:
        archived !== undefined || fields.isActive !== undefined
          ? "MOVIE_PUBLICATION_CHANGED"
          : "MOVIE_UPDATED",
      actorUserId: auth.user.id,
      actorRole: auth.user.role,
      targetType: "Movie",
      targetId: movie.id,
      ipAddress: getClientIp(req),
      metadata: { isActive: movie.isActive, archivedAt: movie.archivedAt },
    });

    return NextResponse.json({ movie });
  } catch {
    return NextResponse.json({ error: "Unable to update movie." }, { status: 500 });
  }
}
