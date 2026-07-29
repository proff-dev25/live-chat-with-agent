import { applyGuestSessionCookie } from "@/lib/guest-auth";
import { prisma } from "@/lib/server/prisma";
import { NextResponse } from "next/server";

/** Create/resume a guest user bound to browserSessionId and issue a signed cookie. */
export async function POST(req: Request) {
  const { browserSessionId } = await req.json().catch(() => ({}));

  if (!browserSessionId || typeof browserSessionId !== "string") {
    return NextResponse.json({ error: "Missing browserSessionId" }, { status: 400 });
  }

  let user = await prisma.user.findUnique({
    where: { browserSessionId },
    select: {
      id: true,
      browserSessionId: true,
      role: true,
    },
  });

  if (!user) {
    user = await prisma.user.create({
      data: {
        role: "CUSTOMER",
        browserSessionId,
        name: "Guest Customer",
      },
      select: {
        id: true,
        browserSessionId: true,
        role: true,
      },
    });
  }

  const response = NextResponse.json({
    id: user.id,
    browserSessionId: user.browserSessionId,
  });
  applyGuestSessionCookie(response, user.id, browserSessionId);
  return response;
}
