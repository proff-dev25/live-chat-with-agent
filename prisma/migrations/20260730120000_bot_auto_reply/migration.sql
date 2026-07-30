-- AlterEnum
ALTER TYPE "UserRole" ADD VALUE IF NOT EXISTS 'BOT';

-- CreateEnum
CREATE TYPE "AutoReplyMode" AS ENUM ('WAITING_ONLY', 'UNTIL_CLAIMED');

-- CreateTable
CREATE TABLE "AppSettings" (
    "id" TEXT NOT NULL DEFAULT 'default',
    "autoReplyEnabled" BOOLEAN NOT NULL DEFAULT false,
    "autoReplyMode" "AutoReplyMode" NOT NULL DEFAULT 'WAITING_ONLY',
    "botDisplayName" TEXT NOT NULL DEFAULT 'Support Bot',
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "updatedById" TEXT,

    CONSTRAINT "AppSettings_pkey" PRIMARY KEY ("id")
);
