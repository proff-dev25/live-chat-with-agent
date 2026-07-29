import { auth } from "@/auth";
import { resolveTrustedGuestUserId } from "@/lib/guest-auth";
import { prisma } from "@/lib/server/prisma";
import { emitSocketEvent, resolveSocketServerUrl } from "@/lib/socket-server-client";
import { NextResponse } from "next/server";
import { z } from "zod";

const readSchema = z.object({
  guestUserId: z.string().cuid().optional(),
});

export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ conversationId: string }> }
) {
  const session = await auth();
  const { conversationId } = await params;
  const serverUrl = resolveSocketServerUrl(req);
  const json = await req.json().catch(() => ({}));
  const parsed = readSchema.safeParse(json);
  const claimedGuestUserId = parsed.success ? parsed.data.guestUserId : undefined;
  const trustedGuestId = resolveTrustedGuestUserId(req, claimedGuestUserId);

  const userId = session?.user?.id ?? trustedGuestId;
  if (!userId) {
    return new NextResponse("Unauthorized", { status: 401 });
  }

  const participant = await prisma.conversationParticipant.findUnique({
    where: {
      conversationId_userId: { conversationId, userId },
    },
  });

  if (!participant) {
    return new NextResponse("Forbidden", { status: 403 });
  }

  const readAt = new Date();
  await prisma.conversationParticipant.update({
    where: { id: participant.id },
    data: { lastReadAt: readAt },
  });

  emitSocketEvent("conversation-read", {
    conversationId,
    userId,
    readAt: readAt.toISOString(),
  }, { serverUrl }).catch((e) => console.error("emitSocketEvent conversation-read error:", e));

  return NextResponse.json({ conversationId, userId, readAt });
}
