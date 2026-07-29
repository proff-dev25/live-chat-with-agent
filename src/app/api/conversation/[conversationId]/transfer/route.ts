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
  const { agentId } = await req.json();

  if (!agentId) {
    return new NextResponse("Missing agentId", { status: 400 });
  }

  const conversation = await prisma.conversation.findUnique({
    where: { id: conversationId },
    select: { assignedAgentId: true, status: true },
  });

  if (!conversation) {
    return new NextResponse("Conversation not found", { status: 404 });
  }

  if (conversation.status === "CLOSED") {
    return new NextResponse("Cannot transfer a closed conversation", { status: 400 });
  }

  const isAdmin = session.user.role === "ADMIN";
  const isAssignedAgent = conversation.assignedAgentId === session.user.id;

  if (!isAdmin && !isAssignedAgent) {
    return new NextResponse("Forbidden", { status: 403 });
  }

  const targetAgent = await prisma.user.findUnique({
    where: { id: agentId },
  });

  if (!targetAgent || targetAgent.role !== "AGENT") {
    return new NextResponse("Agent not found", { status: 404 });
  }

  const updated = await prisma.conversation.update({
    where: { id: conversationId },
    data: {
      assignedAgentId: agentId,
      status: "ACTIVE",
      assignmentType: isAdmin ? "ADMIN_ASSIGNED" : "AGENT_TRANSFERRED",
    },
    include: {
      ...conversationParticipantInclude,
    },
  });

  await prisma.conversationParticipant.createMany({
    data: [{ conversationId, userId: agentId }],
    skipDuplicates: true,
  });

  await emitSocketEvent("chat-updated", updated, { serverUrl });

  return NextResponse.json(updated);
}
