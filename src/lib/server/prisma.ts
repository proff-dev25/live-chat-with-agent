

import { PrismaClient } from "@prisma/client";

const globalForPrisma = global as unknown as {
  prisma: PrismaClient;
};

if (!globalForPrisma.prisma) {
  const client = new PrismaClient();

  if (typeof window === "undefined") {
    import("./redis/prismaRedisCache")
      .then((module) => client.$use(module.prismaRedisCacheMiddleware))
      .catch((error) => {
        console.error("[Prisma Redis Cache] initialization failed", error);
      });
  }

  globalForPrisma.prisma = client;
}



export const prisma =
  globalForPrisma.prisma ||
  new PrismaClient();

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}