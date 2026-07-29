import { auth } from "@/auth";
import {
  DEFAULT_PAGE_SIZE,
  paginatedResponse,
  parsePaginationParams,
} from "@/lib/pagination";
import { conversationParticipantInclude } from "@/lib/safe-user";
import { prisma } from "@/lib/server/prisma";
import { NextResponse } from "next/server";

export async function GET(req: Request) {
  const session = await auth();

  if (!session?.user?.id || (session.user.role !== "AGENT" && session.user.role !== "ADMIN")) {
    return new NextResponse("Unauthorized", { status: 401 });
  }

  const { page, pageSize, skip } = parsePaginationParams(
    new URL(req.url).searchParams,
    { pageSize: DEFAULT_PAGE_SIZE }
  );

  const where = {
    status: "WAITING" as const,
    messages: {
      some: {},
    },
  };

  const [total, conversations] = await Promise.all([
    prisma.conversation.count({ where }),
    prisma.conversation.findMany({
      where,
      include: {
        participants: {
          include: {
            user: {
              select: {
                id: true,
                email: true,
                name: true,
                phoneNumber: true,
                role: true,
                guestReferenceNumber: true,
              },
            },
          },
        },
        assignedAgent: conversationParticipantInclude.assignedAgent,
      },
      orderBy: { updatedAt: "desc" },
      skip,
      take: pageSize,
    }),
  ]);

  return NextResponse.json(paginatedResponse(conversations, total, page, pageSize));
}
