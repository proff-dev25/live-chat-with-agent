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

  const { conversationId } = await req.json();

  if (!conversationId) {
    return new NextResponse("Missing conversationId", { status: 400 });
  }

  const conversation = await prisma.conversation.update({
    where: { id: conversationId },
    data: {
      status: "CLOSED",
    },
    include: {
      ...conversationParticipantInclude,
    },
  });

  await emitSocketEvent("chat-updated", conversation, { serverUrl });

  return NextResponse.json(conversation);
}
