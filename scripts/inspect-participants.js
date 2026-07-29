const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function main() {
  const all = await prisma.conversation.findMany({
    include: {
      participants: true,
      messages: true,
    },
  });
  console.log(JSON.stringify(all.map(conv => ({
    id: conv.id,
    participants: conv.participants.map(p => ({ id: p.id, userId: p.userId })),
    messageCount: conv.messages.length,
  })), null, 2));
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
