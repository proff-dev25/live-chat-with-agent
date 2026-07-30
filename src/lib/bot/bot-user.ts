import { prisma } from "@/lib/server/prisma"

const BOT_EMAIL = "bot@system.local"

export async function getOrCreateBotUser(displayName = "Support Bot") {
  return prisma.user.upsert({
    where: { email: BOT_EMAIL },
    update: {
      role: "BOT",
      name: displayName,
    },
    create: {
      email: BOT_EMAIL,
      role: "BOT",
      name: displayName,
    },
    select: {
      id: true,
      email: true,
      name: true,
      role: true,
      guestReferenceNumber: true,
    },
  })
}
