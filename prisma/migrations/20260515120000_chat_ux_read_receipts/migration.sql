-- CreateEnum
CREATE TYPE "MessageDeliveryStatus" AS ENUM ('SENT', 'FAILED');

-- AlterTable
ALTER TABLE "User" ADD COLUMN "guestReferenceNumber" INTEGER;

-- AlterTable
ALTER TABLE "ConversationParticipant" ADD COLUMN "lastReadAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "Message" ADD COLUMN "status" "MessageDeliveryStatus" NOT NULL DEFAULT 'SENT';

-- CreateIndex
CREATE UNIQUE INDEX "User_guestReferenceNumber_key" ON "User"("guestReferenceNumber");

-- Backfill guest reference numbers for existing anonymous customers
WITH numbered AS (
  SELECT id, ROW_NUMBER() OVER (ORDER BY "createdAt") AS rn
  FROM "User"
  WHERE "guestReferenceNumber" IS NULL
    AND "email" IS NULL
    AND "role" = 'CUSTOMER'
)
UPDATE "User" u
SET "guestReferenceNumber" = numbered.rn
FROM numbered
WHERE u.id = numbered.id;
