import { conversationParticipantInclude } from "@/lib/safe-user"
import { prisma } from "@/lib/server/prisma"
import { emitSocketEvent } from "@/lib/socket-server-client"
import { getOrCreateBotUser } from "@/lib/bot/bot-user"
import { getBotSettings } from "@/lib/bot/config"
import { generateBotReply } from "@/lib/bot/reply"

type HandleAutoReplyArgs = {
  conversationId: string
  customerText: string
  serverUrl?: string
}

/**
 * After a customer message is saved, optionally create a bot reply and
 * broadcast it on the same socket path as human agent messages.
 */
export async function handleCustomerMessageAutoReply({
  conversationId,
  customerText,
  serverUrl,
}: HandleAutoReplyArgs): Promise<void> {
  const settings = await getBotSettings()
  if (!settings.autoReplyEnabled) return

  const conversation = await prisma.conversation.findUnique({
    where: { id: conversationId },
    select: {
      id: true,
      status: true,
      assignedAgentId: true,
      assignmentType: true,
    },
  })

  if (!conversation || conversation.status === "CLOSED") return

  // Human owns the chat — stop auto-reply.
  if (conversation.assignedAgentId) return

  if (
    settings.autoReplyMode === "WAITING_ONLY" &&
    conversation.status !== "WAITING"
  ) {
    return
  }

  const replyBody = generateBotReply(customerText)
  const botUser = await getOrCreateBotUser(settings.botDisplayName)

  const message = await prisma.message.create({
    data: {
      conversationId,
      senderId: botUser.id,
      body: replyBody,
      status: "SENT",
    },
    include: {
      sender: {
        select: {
          id: true,
          email: true,
          name: true,
          role: true,
          guestReferenceNumber: true,
        },
      },
    },
  })

  const updatedConversation = await prisma.conversation.update({
    where: { id: conversationId },
    data: { updatedAt: new Date() },
    include: conversationParticipantInclude,
  })

  await emitSocketEvent(
    "broadcast-message",
    {
      id: message.id,
      body: message.body,
      attachmentStorageKey: message.attachmentStorageKey,
      attachmentName: message.attachmentName,
      attachmentSize: message.attachmentSize,
      attachmentMime: message.attachmentMime,
      sender: message.sender,
      senderId: message.senderId,
      conversationId,
      createdAt: message.createdAt.toISOString(),
      updatedAt: updatedConversation.updatedAt.toISOString(),
    },
    { serverUrl }
  )

  await emitSocketEvent("chat-updated", updatedConversation, { serverUrl })
}
