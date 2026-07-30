import { auth } from "@/auth"
import { getBotSettings, updateBotSettings } from "@/lib/bot"
import { NextResponse } from "next/server"
import { z } from "zod"

const patchSchema = z.object({
  autoReplyEnabled: z.boolean().optional(),
  autoReplyMode: z.enum(["WAITING_ONLY", "UNTIL_CLAIMED"]).optional(),
  botDisplayName: z.string().min(1).max(80).optional(),
})

export async function GET() {
  const session = await auth()

  if (session?.user?.role !== "ADMIN") {
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 })
  }

  const settings = await getBotSettings()
  return NextResponse.json(settings)
}

export async function PATCH(req: Request) {
  const session = await auth()

  if (session?.user?.role !== "ADMIN") {
    return NextResponse.json({ message: "Unauthorized" }, { status: 401 })
  }

  const body = await req.json().catch(() => null)
  const parsed = patchSchema.safeParse(body)

  if (!parsed.success) {
    return NextResponse.json({ message: "Invalid settings payload" }, { status: 400 })
  }

  if (
    parsed.data.autoReplyEnabled === undefined &&
    parsed.data.autoReplyMode === undefined &&
    parsed.data.botDisplayName === undefined
  ) {
    return NextResponse.json({ message: "No settings to update" }, { status: 400 })
  }

  const settings = await updateBotSettings({
    ...parsed.data,
    updatedById: session.user.id,
  })

  return NextResponse.json(settings)
}
