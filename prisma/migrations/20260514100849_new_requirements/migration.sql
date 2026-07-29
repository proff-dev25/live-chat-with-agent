/*
  Warnings:

  - A unique constraint covering the columns `[browserSessionId]` on the table `User` will be added. If there are existing duplicate values, this will fail.

*/
-- CreateEnum
CREATE TYPE "ConversationStatus" AS ENUM ('WAITING', 'ACTIVE', 'CLOSED');

-- AlterTable
ALTER TABLE "Conversation" ADD COLUMN     "assignedAgentId" TEXT,
ADD COLUMN     "status" "ConversationStatus" NOT NULL DEFAULT 'WAITING';

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "browserSessionId" TEXT,
ALTER COLUMN "email" DROP NOT NULL;

-- CreateIndex
CREATE UNIQUE INDEX "User_browserSessionId_key" ON "User"("browserSessionId");

-- AddForeignKey
ALTER TABLE "Conversation" ADD CONSTRAINT "Conversation_assignedAgentId_fkey" FOREIGN KEY ("assignedAgentId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
