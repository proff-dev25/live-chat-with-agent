import { auth } from "@/auth"
import { resolveTrustedGuestUserId } from "@/lib/guest-auth"
import { prisma } from "@/lib/server/prisma"
import { NextResponse } from "next/server"

const FILE_SERVER_INTERNAL_URL = process.env.FILE_SERVER_INTERNAL_URL ?? "http://localhost:4000"
const FILE_SERVER_INTERNAL_TOKEN = process.env.FILE_SERVER_INTERNAL_TOKEN ?? ""

export async function GET(
  req: Request,
  { params }: { params: Promise<{ storageKey: string }> }
) {
  const session = await auth()
  const { storageKey } = await params
  const claimedGuestUserId = new URL(req.url).searchParams.get("guestUserId")
  const trustedGuestId = resolveTrustedGuestUserId(req, claimedGuestUserId)

  if (!storageKey) {
    return new NextResponse("Missing storage key", { status: 400 })
  }

  if (!FILE_SERVER_INTERNAL_TOKEN) {
    return new NextResponse("File server is not configured", { status: 500 })
  }

  const message = await prisma.message.findFirst({
    where: { attachmentStorageKey: storageKey },
    select: {
      conversationId: true,
      conversation: {
        select: {
          participants: { select: { userId: true } },
        },
      },
    },
  })

  if (!message) {
    return new NextResponse("Not found", { status: 404 })
  }

  const userId = session?.user?.id ?? trustedGuestId
  const isStaff =
    session?.user?.role === "AGENT" || session?.user?.role === "ADMIN"
  const isParticipant = Boolean(
    userId && message.conversation.participants.some((p) => p.userId === userId)
  )

  if (!isStaff && !isParticipant) {
    return new NextResponse("Unauthorized", { status: 401 })
  }

  const fetchUrl = `${FILE_SERVER_INTERNAL_URL}/internal/files/${encodeURIComponent(storageKey)}`
  const response = await fetch(fetchUrl, {
    method: "GET",
    headers: {
      "X-Internal-Token": FILE_SERVER_INTERNAL_TOKEN,
    },
  })

  if (!response.ok) {
    const errorText = await response.text()
    return new NextResponse(errorText || "Failed to fetch file", {
      status: response.status,
    })
  }

  const headers = new Headers()
  const contentType = response.headers.get("content-type")
  const contentLength = response.headers.get("content-length")
  const contentDisposition = response.headers.get("content-disposition")

  if (contentType) headers.set("Content-Type", contentType)
  if (contentLength) headers.set("Content-Length", contentLength)
  if (contentDisposition) headers.set("Content-Disposition", contentDisposition)

  return new NextResponse(response.body, {
    headers,
    status: 200,
  })
}
