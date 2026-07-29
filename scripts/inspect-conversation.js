const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

async function main() {
  const conv = await prisma.conversation.findFirst({
    include: {
      participants: { include: { user: true } },
      messages: true,
    },
  });
  console.log(JSON.stringify(conv, null, 2));
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
