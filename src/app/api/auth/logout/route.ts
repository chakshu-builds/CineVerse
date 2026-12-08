import { NextRequest, NextResponse } from "next/server";
import { clearAuthCookie, resolveUserSession } from "@/lib/server/auth";
import { prisma } from "@/lib/server/prisma";
import { verifySameOrigin } from "@/lib/server/session";

export async function POST(req: NextRequest) {
  if (!verifySameOrigin(req)) {
    return NextResponse.json({ error: "Invalid origin." }, { status: 403 });
  }

  const resolved = await resolveUserSession(req);
  if (resolved) {
    await prisma.userSession
      .delete({ where: { id: resolved.session.id } })
      .catch(() => {});
  }

  const res = NextResponse.json({ ok: true });
  clearAuthCookie(res);
  return res;
}
