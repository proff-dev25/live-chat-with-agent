import { auth } from "@/auth"
import { handleCustomerMessageAutoReply } from "@/lib/bot"
import { resolveTrustedGuestUserId } from "@/lib/guest-auth"
import { conversationParticipantInclude, publicUserSelect } from "@/lib/safe-user"
import { prisma } from "@/lib/server/prisma"
import { emitSocketEvent, resolveSocketServerUrl } from "@/lib/socket-server-client"
import { NextResponse } from "next/server"
import { z } from "zod"
import { randomUUID } from "crypto"
import { slidingWindowGPRL } from "@/lib/server/redis/ratelimit"

const messageSchema = z.object({
  conversationId: z.string().cuid(),
  body: z.string().min(1),
  guestUserId: z.string().cuid().optional(),
})

const MAX_ATTACHMENT_BYTES = Number(process.env.MAX_FILE_UPLOAD_BYTES ?? process.env.MAX_FILE_SIZE ?? 100 * 1024 * 1024)
const FILE_SERVER_INTERNAL_URL = process.env.FILE_SERVER_INTERNAL_URL ?? "http://localhost:4000"
const FILE_SERVER_INTERNAL_TOKEN = process.env.FILE_SERVER_INTERNAL_TOKEN ?? ""

function sanitizeAttachmentName(filename: string) {
  return filename
    .replace(/\s+/g, "-")
    .replace(/[^a-zA-Z0-9._-]/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 120)
}

function isAgentRole(role?: string) {
  return role === "AGENT" || role === "ADMIN"
}

async function uploadFileToInternalServer(file: File, storageKey: string) {
  const uploadUrl = `${FILE_SERVER_INTERNAL_URL}/internal/files/${encodeURIComponent(storageKey)}`
  const response = await fetch(uploadUrl, {
    method: "PUT",
    body: file.stream(),
    headers: {
      "Content-Type": file.type || "application/octet-stream",
      "Content-Length": file.size.toString(),
      "X-Internal-Token": FILE_SERVER_INTERNAL_TOKEN,
    },
      // @ts-expect-error: duplex is not yet in types
    duplex: "half",
  })

  if (!response.ok) {
    const text = await response.text()
    throw new Error(`File upload failed with ${response.status}: ${text}`)
  }

  return response.json()
}

export async function GET() {
  const session = await auth()
  if (!session?.user?.id) {
    return new NextResponse("Unauthorized", { status: 401 })
  }

  const messages = await prisma.message.findMany({
    where: {
      conversation: {
        participants: {
          some: {
            userId: session.user.id,
          },
        },
      },
    },
    include: {
      sender: {
        select: {
          id: true,
          email: true,
          name: true,
          role: true,
          phoneNumber: true,
          guestReferenceNumber: true,
        },
      },
      conversation: {
        select: {
          id: true,
        },
      },
    },
    orderBy: {
      createdAt: "desc",
    },
  })

  return NextResponse.json(messages)
}

export async function POST(req: Request) {
  const session = await auth()
  const serverUrl = resolveSocketServerUrl(req)

  try {
    const contentType = req.headers.get("content-type") ?? ""
    let conversationId = ""
    let body = ""
    let claimedGuestUserId: string | undefined
    let attachment: File | null = null

    if (contentType.includes("multipart/form-data")) {
      const formData = await req.formData()
      conversationId = String(formData.get("conversationId") ?? "")
      const rawBody = formData.get("body")
      body = typeof rawBody === "string" ? rawBody.trim() : ""
      const rawGuestUserId = formData.get("guestUserId")
      claimedGuestUserId = typeof rawGuestUserId === "string" ? rawGuestUserId : undefined
      const attachmentValue = formData.get("attachment")
      if (attachmentValue instanceof File) {
        attachment = attachmentValue
      }
    } else {
      const json = await req.json()
      const data = messageSchema.parse(json)
      conversationId = data.conversationId
      body = data.body
      claimedGuestUserId = data.guestUserId
    }

    if (!conversationId) {
      return NextResponse.json({ error: "Missing conversationId" }, { status: 400 })
    }

    if (!body && !attachment) {
      return NextResponse.json({ error: "Message body or attachment required" }, { status: 400 })
    }

    const conversation = await prisma.conversation.findUnique({
      where: { id: conversationId },
      include: {
        participants: {
          include: {
            user: { select: publicUserSelect },
          },
        },
        _count: {
          select: { messages: true },
        },
      },
    })

    if (!conversation) {
      return new NextResponse("Conversation not found", { status: 404 })
    }

    const trustedGuestId = resolveTrustedGuestUserId(req, claimedGuestUserId)
    const senderId = session?.user?.id ?? trustedGuestId
    if (!senderId) {
      return new NextResponse("Unauthorized", { status: 401 })
    }

    const isParticipant = conversation.participants.some(
      (participant: { userId: string; user: { email?: string | null } }) =>
        participant.userId === senderId ||
        (session?.user?.email &&
          participant.user?.email?.toLowerCase() === session.user.email.toLowerCase())
    )

    if (!isParticipant) {
      return new NextResponse("Forbidden", { status: 403 })
    }

    if (conversation.status === "CLOSED") {
      return new NextResponse("Conversation is closed", { status: 400 })
    }

    if (attachment) {
      if (!FILE_SERVER_INTERNAL_TOKEN) {
        return new NextResponse("File server is not configured", { status: 500 })
      }

      if (attachment.size > MAX_ATTACHMENT_BYTES) {
        return NextResponse.json(
          {
            error: "Attachment too large",
            maxSize: MAX_ATTACHMENT_BYTES,
            providedSize: attachment.size,
          },
          { status: 413 }
        )
      }

      const uploadIdentifier = senderId
      const limiterName = isAgentRole(session?.user?.role)
        ? "agentUploadRateLimit"
        : "clientUploadRateLimit"
      const allowed = await slidingWindowGPRL(limiterName, uploadIdentifier).isAllowed()

      if (!allowed) {
        return NextResponse.json(
          { error: "Too many attachments uploaded. Try again later." },
          { status: 429 }
        )
      }
    }

    const sender = await prisma.user.findUnique({ where: { id: senderId } })
    if (!sender) {
      return new NextResponse("Sender not found", { status: 404 })
    }

    const messageData:{
      conversationId:string
      body:string
      senderId:string
      status: "SENT",
      attachmentStorageKey?:string,
      attachmentName?:string
      attachmentSize?:number
      attachmentMime?:string
    } = {
      conversationId,
      body,
      senderId,
      status: "SENT"
    }

    if (attachment) {
      const sanitizedName = sanitizeAttachmentName(attachment.name || "attachment")
      const storageKey = `attachments/${conversationId}/${randomUUID()}-${sanitizedName}`
      await uploadFileToInternalServer(attachment, storageKey)
      messageData.attachmentStorageKey = storageKey
      messageData.attachmentName = attachment.name
      messageData.attachmentSize = Number(attachment.size)
      messageData.attachmentMime = attachment.type || "application/octet-stream"
    }

    const message = await prisma.message.create({
      data: messageData,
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

    if (conversation._count.messages === 0) {
      // Emit socket event asynchronously without blocking response
      emitSocketEvent("new-waiting-chat", updatedConversation, { serverUrl }).catch((err) =>
        console.error("emitSocketEvent new-waiting-chat error:", err)
      )
    }

    // Emit socket events asynchronously without blocking response
    emitSocketEvent("broadcast-message", {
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
    }, { serverUrl }).catch((err) => console.error("emitSocketEvent broadcast-message error:", err))

    emitSocketEvent("chat-updated", updatedConversation, { serverUrl }).catch((err) =>
      console.error("emitSocketEvent chat-updated error:", err)
    )

    if (sender.role === "CUSTOMER" && body) {
      handleCustomerMessageAutoReply({
        conversationId,
        customerText: body,
        serverUrl,
      }).catch((err) => console.error("bot auto-reply error:", err))
    }

    return NextResponse.json(message)
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(error.issues, { status: 400 })
    }
    console.error("POST /api/messages error:", error)
    return new NextResponse("Internal Server Error", { status: 500 })
  }
}
