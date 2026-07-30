import type { AppSettings, AutoReplyMode } from "@prisma/client"
import { prisma } from "@/lib/server/prisma"

export type BotSettings = Pick<
  AppSettings,
  "autoReplyEnabled" | "autoReplyMode" | "botDisplayName"
>

const defaults: BotSettings = {
  autoReplyEnabled: false,
  autoReplyMode: "WAITING_ONLY",
  botDisplayName: "Support Bot",
}

export async function getBotSettings(): Promise<BotSettings> {
  const settings = await prisma.appSettings.upsert({
    where: { id: "default" },
    update: {},
    create: {
      id: "default",
      ...defaults,
    },
    select: {
      autoReplyEnabled: true,
      autoReplyMode: true,
      botDisplayName: true,
    },
  })

  return settings
}

export async function updateBotSettings(input: {
  autoReplyEnabled?: boolean
  autoReplyMode?: AutoReplyMode
  botDisplayName?: string
  updatedById?: string
}): Promise<BotSettings> {
  const settings = await prisma.appSettings.upsert({
    where: { id: "default" },
    update: {
      ...(input.autoReplyEnabled !== undefined
        ? { autoReplyEnabled: input.autoReplyEnabled }
        : {}),
      ...(input.autoReplyMode !== undefined
        ? { autoReplyMode: input.autoReplyMode }
        : {}),
      ...(input.botDisplayName !== undefined
        ? { botDisplayName: input.botDisplayName.trim() || defaults.botDisplayName }
        : {}),
      updatedById: input.updatedById,
    },
    create: {
      id: "default",
      autoReplyEnabled: input.autoReplyEnabled ?? defaults.autoReplyEnabled,
      autoReplyMode: input.autoReplyMode ?? defaults.autoReplyMode,
      botDisplayName:
        input.botDisplayName?.trim() || defaults.botDisplayName,
      updatedById: input.updatedById,
    },
    select: {
      autoReplyEnabled: true,
      autoReplyMode: true,
      botDisplayName: true,
    },
  })

  return settings
}
