import { prisma } from "@/lib/server/prisma";

/**
 * Uncached count (Prisma middleware excludes `count` from Redis cache).
 * Customer messages after the agent's lastReadAt count as unread.
 */
export async function getUnreadCountForAgent(
  conversationId: string,
  agentUserId: string
): Promise<number> {
  const participant = await prisma.conversationParticipant.findUnique({
    where: {
      conversationId_userId: {
        conversationId,
        userId: agentUserId,
      },
    },
    select: { lastReadAt: true },
  });

  const lastReadAt = participant?.lastReadAt;

  return prisma.message.count({
    where: {
      conversationId,
      sender: { role: "CUSTOMER" },
      ...(lastReadAt ? { createdAt: { gt: lastReadAt } } : {}),
    },
  });
}

/** Batch unread counts for agent inbox lists. */
export async function getUnreadCountsForAgent(
  conversationIds: string[],
  agentUserId: string
): Promise<Record<string, number>> {
  const counts: Record<string, number> = {};
  await Promise.all(
    conversationIds.map(async (id) => {
      counts[id] = await getUnreadCountForAgent(id, agentUserId);
    })
  );
  return counts;
}
