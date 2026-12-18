/*
  Warnings:

  - A unique constraint covering the columns `[agentId]` on the table `TwilioWhatsAppConnection` will be added. If there are existing duplicate values, this will fail.
  - A unique constraint covering the columns `[agentId]` on the table `WhatsAppConnection` will be added. If there are existing duplicate values, this will fail.

*/
-- CreateEnum
CREATE TYPE "BudgetStatus" AS ENUM ('ACTIVE', 'EXCEEDED', 'PAUSED');

-- CreateEnum
CREATE TYPE "LLMProvider" AS ENUM ('OPENAI', 'ANTHROPIC', 'GOOGLE', 'OLLAMA', 'CUSTOM');

-- DropIndex
DROP INDEX "KnowledgeChunk_embedding_hnsw_idx";

-- DropIndex
DROP INDEX "Message_conversationId_createdAt_idx";

-- DropIndex
DROP INDEX "TelegramConnection_tenantId_key";

-- DropIndex
DROP INDEX "WhatsAppConnection_tenantId_key";

-- AlterTable
ALTER TABLE "TwilioWhatsAppConnection" ADD COLUMN     "agentId" TEXT;

-- AlterTable
ALTER TABLE "WhatsAppConnection" ADD COLUMN     "agentId" TEXT,
ADD COLUMN     "phoneNumber" TEXT;

-- CreateTable
CREATE TABLE "CostBudget" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "periodStart" TIMESTAMP(3) NOT NULL,
    "periodEnd" TIMESTAMP(3) NOT NULL,
    "limitUsd" DOUBLE PRECISION NOT NULL,
    "usedUsd" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "alertAt" DOUBLE PRECISION NOT NULL,
    "status" "BudgetStatus" NOT NULL DEFAULT 'ACTIVE',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CostBudget_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TokenUsageLog" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "agentId" TEXT,
    "provider" "LLMProvider" NOT NULL,
    "model" TEXT NOT NULL,
    "inputTokens" INTEGER NOT NULL,
    "outputTokens" INTEGER NOT NULL,
    "totalTokens" INTEGER NOT NULL,
    "costUsd" DOUBLE PRECISION NOT NULL,
    "executionId" TEXT,
    "metadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TokenUsageLog_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "CostBudget_tenantId_periodStart_idx" ON "CostBudget"("tenantId", "periodStart");

-- CreateIndex
CREATE INDEX "CostBudget_tenantId_status_idx" ON "CostBudget"("tenantId", "status");

-- CreateIndex
CREATE INDEX "TokenUsageLog_tenantId_createdAt_idx" ON "TokenUsageLog"("tenantId", "createdAt");

-- CreateIndex
CREATE INDEX "TokenUsageLog_agentId_createdAt_idx" ON "TokenUsageLog"("agentId", "createdAt");

-- CreateIndex
CREATE INDEX "TokenUsageLog_provider_createdAt_idx" ON "TokenUsageLog"("provider", "createdAt");

-- CreateIndex
CREATE INDEX "Agent_tenantId_status_isDefault_idx" ON "Agent"("tenantId", "status", "isDefault");

-- CreateIndex
CREATE INDEX "Agent_tenantId_status_priority_idx" ON "Agent"("tenantId", "status", "priority");

-- CreateIndex
CREATE INDEX "Agent_publishStatus_createdAt_idx" ON "Agent"("publishStatus", "createdAt");

-- CreateIndex
CREATE INDEX "AgentExecution_tenantId_agentId_createdAt_idx" ON "AgentExecution"("tenantId", "agentId", "createdAt" DESC);

-- CreateIndex
CREATE INDEX "AgentExecution_tenantId_status_createdAt_idx" ON "AgentExecution"("tenantId", "status", "createdAt");

-- CreateIndex
CREATE INDEX "Message_conversationId_createdAt_idx" ON "Message"("conversationId", "createdAt" DESC);

-- CreateIndex
CREATE INDEX "Message_tenantId_sender_createdAt_idx" ON "Message"("tenantId", "sender", "createdAt");

-- CreateIndex
CREATE INDEX "TelegramConnection_agentId_idx" ON "TelegramConnection"("agentId");

-- CreateIndex
CREATE UNIQUE INDEX "TwilioWhatsAppConnection_agentId_key" ON "TwilioWhatsAppConnection"("agentId");

-- CreateIndex
CREATE INDEX "TwilioWhatsAppConnection_agentId_idx" ON "TwilioWhatsAppConnection"("agentId");

-- CreateIndex
CREATE UNIQUE INDEX "WhatsAppConnection_agentId_key" ON "WhatsAppConnection"("agentId");

-- CreateIndex
CREATE INDEX "WhatsAppConnection_agentId_idx" ON "WhatsAppConnection"("agentId");

-- AddForeignKey
ALTER TABLE "WhatsAppConnection" ADD CONSTRAINT "WhatsAppConnection_agentId_fkey" FOREIGN KEY ("agentId") REFERENCES "Agent"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TwilioWhatsAppConnection" ADD CONSTRAINT "TwilioWhatsAppConnection_agentId_fkey" FOREIGN KEY ("agentId") REFERENCES "Agent"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CostBudget" ADD CONSTRAINT "CostBudget_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TokenUsageLog" ADD CONSTRAINT "TokenUsageLog_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TokenUsageLog" ADD CONSTRAINT "TokenUsageLog_agentId_fkey" FOREIGN KEY ("agentId") REFERENCES "Agent"("id") ON DELETE SET NULL ON UPDATE CASCADE;
