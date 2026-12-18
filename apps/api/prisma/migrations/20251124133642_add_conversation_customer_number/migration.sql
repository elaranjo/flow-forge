-- AlterTable
ALTER TABLE "Conversation" ADD COLUMN     "customerNumber" TEXT,
ADD COLUMN     "lastMessageAt" TIMESTAMP(3);

-- CreateIndex
CREATE INDEX "Conversation_tenantId_customerNumber_idx" ON "Conversation"("tenantId", "customerNumber");
