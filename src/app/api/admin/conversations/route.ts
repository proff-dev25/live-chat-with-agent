import { auth } from "@/auth";
import { conversationParticipantInclude } from "@/lib/safe-user";
import { prisma } from "@/lib/server/prisma";
import { NextResponse } from "next/server";

export async function GET() {
  const session = await auth();

  if (!session?.user?.id || session.user.role !== "ADMIN") {
    return new NextResponse("Unauthorized", { status: 401 });
  }

  const conversations = await prisma.conversation.findMany({
    include: {
      ...conversationParticipantInclude,
    },
    orderBy: {
      updatedAt: "desc",
    },
  });

  return NextResponse.json(conversations);
}
