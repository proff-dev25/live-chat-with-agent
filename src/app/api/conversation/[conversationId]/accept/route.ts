import { auth } from "@/auth";
import { prisma } from "@/lib/server/prisma";
import { conversationParticipantInclude } from "@/lib/safe-user";
import { emitSocketEvent, resolveSocketServerUrl } from "@/lib/socket-server-client";
import { NextResponse } from "next/server";

export async function POST(
  req: Request,
  { params }: { params: Promise<{ conversationId: string }> }
) {
  const session = await auth();
  const serverUrl = resolveSocketServerUrl(req);

  if (!session?.user?.id || (session.user.role !== "AGENT" && session.user.role !== "ADMIN")) {
    return new NextResponse("Unauthorized", { status: 401 });
  }

  const { conversationId } = await params;

  const updated = await prisma.conversation.updateMany({
    where: {
      id: conversationId,
      status: "WAITING",
    },
    data: {
      status: "ACTIVE",
      assignedAgentId: session.user.id,
      assignmentType: "CLAIMED",
    },
  });

  if (updated.count === 0) {
    return new NextResponse("Chat already accepted or not found", { status: 409 });
  }

  await prisma.conversationParticipant.createMany({
    data: [{
      conversationId,
      userId: session.user.id,
    }],
    skipDuplicates: true,
  });

  const conversation = await prisma.conversation.findUnique({
    where: { id: conversationId },
    include: {
      ...conversationParticipantInclude,
    },
  });

  if (conversation) {
    await emitSocketEvent("chat-updated", conversation, { serverUrl });
  }

  return NextResponse.json(conversation);
}
