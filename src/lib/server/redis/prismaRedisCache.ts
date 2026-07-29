import "server-only";

import crypto from "crypto";
import { createCache } from "async-cache-dedupe";
import { getConnection } from "./index";
import type { Prisma } from "@prisma/client";

const redisClient = getConnection();
const cacheTime = Number(process.env.PRISMA_REDIS_CACHE_TIME ?? 300);
const referencesTTL = Number(process.env.PRISMA_REDIS_REFERENCES_TTL ?? 300);

const defaultMutationMethods = [
  "create",
  "createMany",
  "update",
  "updateMany",
  "upsert",
  "delete",
  "deleteMany",
  "executeRaw",
  "executeRawUnsafe",
];

const hashQuery = (params: Prisma.MiddlewareParams) =>
  crypto.createHash("sha256").update(JSON.stringify(params)).digest("hex");

const cache = createCache({
  storage: {
    type: "redis",
    options: {
      client: redisClient,
      invalidation: {
        referencesTTL,
      },
    },
  },
  ttl: cacheTime,
  onMiss: (key: string) => {
    console.log("[Prisma Redis Cache] miss", key);
  },
  onHit: (key: string) => {
    console.log("[Prisma Redis Cache] hit", key);
  },
  onError: (error: unknown) => {
    console.error("[Prisma Redis Cache]", error);
  },
});

type ModelConfig = {
  model: string;
  cacheTime: number;
  invalidateRelated?: string[];
};

const models: ModelConfig[] = [
  {
    model: "Message",
    cacheTime,
    invalidateRelated: ["Conversation", "User", "ConversationParticipant"],
  },
  {
    model: "Conversation",
    cacheTime,
    invalidateRelated: ["Message", "User", "ConversationParticipant"],
  },
  {
    model: "ConversationParticipant",
    cacheTime,
    invalidateRelated: ["Conversation", "Message", "User"],
  },
  {
    model: "User",
    cacheTime,
    invalidateRelated: ["Conversation", "ConversationParticipant"],
  },
];

const getModelConfig = (model: string | undefined) =>
  models.find((entry) => entry.model === model);

export const prismaRedisCacheMiddleware = async (
  params: Prisma.MiddlewareParams,
  next: (params: Prisma.MiddlewareParams) => Promise<unknown>
) => {
  const excludedMethods = ["count", "groupBy"];
  const excludedModels = ["Session", "VerificationToken"];

  const model = typeof params.model === "string" ? params.model : undefined;
  const isMutation = defaultMutationMethods.includes(params.action as string);
  const isExcludedMethod = excludedMethods.includes(params.action as string);
  const isExcludedModel = model ? excludedModels.includes(model) : true;

  const modelConfig = getModelConfig(model);

  if (model && !isExcludedModel && !isExcludedMethod && !isMutation) {
    const anyCache = cache as unknown as Record<string, unknown>;
    if (!anyCache[model]) {
      cache.define(
        model,
        {
          ttl: modelConfig?.cacheTime ?? cacheTime,
          serialize: hashQuery,
          references: ({ params: p }: { params: Prisma.MiddlewareParams }, key: string) => [
            `${modelConfig?.model ?? p.model}~${key}`,
          ],
        },
        async ({ cb, params: p }: { cb: (params: Prisma.MiddlewareParams) => Promise<unknown>; params: Prisma.MiddlewareParams }) =>
          cb(p)
      );
    }

    try {
      const cacheFn = (
        cache as unknown as Record<string, (args: unknown) => Promise<unknown>>
      )[model];
      return await cacheFn({ params, cb: next });
    } catch (error) {
      console.error(error);
      return next(params);
    }
  }

  const result = await next(params);

  if (isMutation && model && !isExcludedModel) {
    await cache.invalidateAll(`*${model}~*`);
    if (modelConfig?.invalidateRelated) {
      await Promise.all(
        modelConfig.invalidateRelated.map((related) =>
          cache.invalidateAll(`*${related}~*`)
        )
      );
    }
  }

  return result;
};
