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

  const conversation = await prisma.conversation.findUnique({
    where: { id: conversationId },
    select: { assignedAgentId: true, status: true },
  });

  if (!conversation) {
    return new NextResponse("Conversation not found", { status: 404 });
  }

  const isAdmin = session.user.role === "ADMIN";
  const isAssignedAgent = conversation.assignedAgentId === session.user.id;

  if (!isAdmin && !isAssignedAgent) {
    return new NextResponse("Forbidden", { status: 403 });
  }

  if (conversation.status !== "CLOSED") {
    return new NextResponse("Only closed conversations can be reopened", { status: 400 });
  }

  const updated = await prisma.conversation.update({
    where: { id: conversationId },
    data: { status: "ACTIVE" },
    include: {
      ...conversationParticipantInclude,
    },
  });

  await emitSocketEvent("chat-updated", updated, { serverUrl });

  return NextResponse.json(updated);
}
