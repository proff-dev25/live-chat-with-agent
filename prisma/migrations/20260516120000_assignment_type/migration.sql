-- CreateEnum
CREATE TYPE "AssignmentType" AS ENUM ('UNASSIGNED', 'CLAIMED', 'ADMIN_ASSIGNED', 'AGENT_TRANSFERRED');

-- AlterTable
ALTER TABLE "Conversation" ADD COLUMN "assignmentType" "AssignmentType" NOT NULL DEFAULT 'UNASSIGNED';
