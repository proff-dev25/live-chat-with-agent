import { auth } from "@/auth";
import { prisma } from "@/lib/server/prisma";
import { conversationParticipantInclude } from "@/lib/safe-user";
import { emitSocketEvent, resolveSocketServerUrl } from "@/lib/socket-server-client";
import { NextResponse } from "next/server";

export async function POST(req: Request) {
  const session = await auth();
  const serverUrl = resolveSocketServerUrl(req);

  if (!session?.user?.id || session.user.role !== "ADMIN") {
    return new NextResponse("Unauthorized", { status: 401 });
  }

  const { conversationId, agentId } = await req.json();

  if (!conversationId || !agentId) {
    return new NextResponse("Missing conversationId or agentId", { status: 400 });
  }

  const agent = await prisma.user.findUnique({
    where: { id: agentId },
  });

  if (!agent || agent.role !== "AGENT") {
    return new NextResponse("Agent not found", { status: 404 });
  }

  const conversation = await prisma.conversation.update({
    where: { id: conversationId },
    data: {
      assignedAgentId: agentId,
      status: "ACTIVE",
      assignmentType: "ADMIN_ASSIGNED",
    },
    include: {
      ...conversationParticipantInclude,
    },
  });

  await prisma.conversationParticipant.createMany({
    data: [{
      conversationId,
      userId: agentId,
    }],
    skipDuplicates: true,
  });

  await emitSocketEvent("chat-updated", conversation, { serverUrl });

  return NextResponse.json(conversation);
}
