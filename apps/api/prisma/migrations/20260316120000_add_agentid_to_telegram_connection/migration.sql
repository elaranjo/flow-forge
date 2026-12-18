-- AlterTable
ALTER TABLE "TelegramConnection" ADD COLUMN     "agentId" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "TelegramConnection_agentId_key" ON "TelegramConnection"("agentId");

-- AddForeignKey
ALTER TABLE "TelegramConnection" ADD CONSTRAINT "TelegramConnection_agentId_fkey" FOREIGN KEY ("agentId") REFERENCES "Agent"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AlterTable - Add botUsername if not exists
ALTER TABLE "TelegramConnection" ADD COLUMN IF NOT EXISTS "botUsername" TEXT;
