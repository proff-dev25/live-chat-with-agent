import { auth } from "@/auth"
import { resolveTrustedGuestUserId } from "@/lib/guest-auth"
import { prisma } from "@/lib/server/prisma"
import { NextResponse } from "next/server"

export async function GET(
  req: Request,
  { params }: { params: Promise<{ conversationId: string }> }
) {
  const searchParams = new URL(req.url).searchParams;
  const claimedGuestUserId = searchParams.get("guestUserId");
  const session = await auth();
  const { conversationId } = await params;

  const conversation = await prisma.conversation.findUnique({
    where: { id: conversationId },
    include: {
      participants: {
        include: {
          user: {
            select: {
              id: true,
              name: true,
              image: true,
              email: true,
              role: true,
              guestReferenceNumber: true,
            },
          },
        },
      },
    },
  });

  if (!conversation) {
    return new NextResponse("Conversation not found", { status: 404 });
  }

  const trustedGuestId = resolveTrustedGuestUserId(req, claimedGuestUserId);
  const authorizedUserId = session?.user?.id || trustedGuestId;

  if (!authorizedUserId) {
    return new NextResponse("Unauthorized", { status: 401 });
  }

  const isParticipant = conversation.participants.some(
    (participant) =>
      participant.userId === authorizedUserId ||
      (session?.user?.email &&
        participant.user?.email?.toLowerCase() === session.user.email.toLowerCase())
  );

  const isStaff =
    session?.user?.role === "AGENT" || session?.user?.role === "ADMIN";

  if (!isParticipant && !isStaff) {
    return new NextResponse("Forbidden", { status: 403 });
  }

  const messages = await prisma.message.findMany({
    where: { conversationId },
    include: {
      sender: {
        select: {
          id: true,
          name: true,
          image: true,
          email: true,
          role: true,
          phoneNumber: true,
          guestReferenceNumber: true,
        },
      },
    },
    orderBy: { createdAt: "asc" },
  });

  const peerParticipant = conversation.participants.find(
    (p) => p.userId !== authorizedUserId
  );

  const toISOString = (value: Date | string | null | undefined) =>
    value ? new Date(value).toISOString() : null

  return NextResponse.json({
    messages,
    peerLastReadAt: toISOString(peerParticipant?.lastReadAt),
    participants: conversation.participants.map((p) => ({
      userId: p.userId,
      lastReadAt: toISOString(p.lastReadAt),
    })),
  });
}
