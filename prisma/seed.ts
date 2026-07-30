import { PrismaClient } from "@prisma/client"

const prisma = new PrismaClient()

const BOT_EMAIL = "bot@system.local"

async function main() {
  await prisma.appSettings.upsert({
    where: { id: "default" },
    update: {},
    create: {
      id: "default",
      autoReplyEnabled: false,
      autoReplyMode: "WAITING_ONLY",
      botDisplayName: "Support Bot",
    },
  })

  await prisma.user.upsert({
    where: { email: BOT_EMAIL },
    update: {
      role: "BOT",
      name: "Support Bot",
    },
    create: {
      email: BOT_EMAIL,
      role: "BOT",
      name: "Support Bot",
    },
  })

  console.log(`Bot user seeded: ${BOT_EMAIL}`)

  const agentEmail = process.env.SEED_AGENT_EMAIL?.trim().toLowerCase()

  if (!agentEmail) {
    console.warn("SEED_AGENT_EMAIL not set, skipping agent seeding.")
    return
  }

  await prisma.user.upsert({
    where: { email: agentEmail },
    update: { role: "AGENT" },
    create: {
      email: agentEmail,
      role: "AGENT",
    },
  })

  console.log(`Agent seeded: ${agentEmail}`)
}

main()
  .catch((e) => {
    console.error(e)
    process.exit(1)
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
