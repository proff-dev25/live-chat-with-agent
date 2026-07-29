import { auth } from "@/auth";
import {
  DEFAULT_PAGE_SIZE,
  paginatedResponse,
  parsePaginationParams,
} from "@/lib/pagination";
import { conversationParticipantInclude } from "@/lib/safe-user";
import { prisma } from "@/lib/server/prisma";
import { getUnreadCountsForAgent } from "@/lib/unread-count";
import { NextResponse } from "next/server";

export async function GET(req: Request) {
  const session = await auth();

  if (!session?.user?.id || (session.user.role !== "AGENT" && session.user.role !== "ADMIN")) {
    return NextResponse.json(
      paginatedResponse([], 0, 1, DEFAULT_PAGE_SIZE),
      { status: 401 }
    );
  }

  const agentId = session.user.id;
  const searchParams = new URL(req.url).searchParams;
  const { page, pageSize, skip } = parsePaginationParams(searchParams, {
    pageSize: DEFAULT_PAGE_SIZE,
  });

  const statusFilter = searchParams.get("status");
  const status =
    statusFilter === "CLOSED"
      ? ("CLOSED" as const)
      : statusFilter === "ACTIVE"
        ? ("ACTIVE" as const)
        : null;

  const where = {
    assignedAgentId: agentId,
    status: status ? status : { in: ["ACTIVE" as const, "CLOSED" as const] },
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

  const unreadById = await getUnreadCountsForAgent(
    conversations.map((c) => c.id),
    agentId
  );

  const items = conversations.map((conversation) => ({
    ...conversation,
    unreadCount: unreadById[conversation.id] ?? 0,
  }));

  return NextResponse.json(paginatedResponse(items, total, page, pageSize));
}
