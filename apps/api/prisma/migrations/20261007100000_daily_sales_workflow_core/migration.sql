-- CreateEnum
CREATE TYPE "MailboxSyncStatus" AS ENUM ('ACTIVE', 'NEEDS_REAUTH', 'PAUSED', 'ERROR');

-- CreateEnum
CREATE TYPE "EmailDirection" AS ENUM ('INBOUND', 'OUTBOUND');

-- CreateEnum
CREATE TYPE "EmailDeliveryStatus" AS ENUM ('RECEIVED', 'QUEUED', 'SENDING', 'SENT', 'FAILED', 'UNKNOWN');

-- CreateEnum
CREATE TYPE "ConversationControlMode" AS ENUM ('BOT', 'HUMAN');

-- CreateEnum
CREATE TYPE "SalesSequenceStatus" AS ENUM ('DRAFT', 'ACTIVE', 'PAUSED', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "SalesSequenceRunStatus" AS ENUM ('RUNNING', 'PAUSED', 'COMPLETED', 'CANCELLED', 'FAILED');

-- CreateEnum
CREATE TYPE "NextActionStatus" AS ENUM ('OPEN', 'SNOOZED', 'DONE');

-- AlterEnum
ALTER TYPE "ActivityEntityType" ADD VALUE 'EMAIL';

-- AlterTable
ALTER TABLE "Conversation" ADD COLUMN     "assignedGroupId" TEXT,
ADD COLUMN     "assigneeId" TEXT,
ADD COLUMN     "contactId" TEXT,
ADD COLUMN     "controlMode" "ConversationControlMode" NOT NULL DEFAULT 'BOT',
ADD COLUMN     "dealId" TEXT,
ADD COLUMN     "leadId" TEXT;

-- AlterTable
ALTER TABLE "Task" ADD COLUMN "snoozedUntil" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "Tenant" ADD COLUMN     "sales_workflow_settings" JSONB;

-- CreateTable
CREATE TABLE "EmailMailbox" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "provider" "OAuthProvider" NOT NULL,
    "email" TEXT NOT NULL,
    "accessToken" TEXT NOT NULL,
    "refreshToken" TEXT,
    "expiresAt" TIMESTAMP(3),
    "scopes" TEXT[],
    "syncStatus" "MailboxSyncStatus" NOT NULL DEFAULT 'ACTIVE',
    "syncCursor" TEXT,
    "lastSyncedAt" TIMESTAMP(3),
    "lastSyncError" TEXT,
    "disconnectedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EmailMailbox_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EmailThread" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "mailboxId" TEXT NOT NULL,
    "externalThreadId" TEXT NOT NULL,
    "subject" TEXT,
    "participants" JSONB,
    "lastMessageAt" TIMESTAMP(3),
    "associationStatus" TEXT NOT NULL DEFAULT 'UNLINKED',
    "contactId" TEXT,
    "leadId" TEXT,
    "dealId" TEXT,
    "conversationId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EmailThread_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EmailMessage" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "mailboxId" TEXT NOT NULL,
    "threadId" TEXT NOT NULL,
    "providerMessageId" TEXT NOT NULL,
    "direction" "EmailDirection" NOT NULL,
    "deliveryStatus" "EmailDeliveryStatus" NOT NULL DEFAULT 'RECEIVED',
    "fromEmail" TEXT NOT NULL,
    "toEmails" JSONB NOT NULL,
    "ccEmails" JSONB,
    "subject" TEXT,
    "textBody" TEXT,
    "htmlBody" TEXT,
    "sentAt" TIMESTAMP(3),
    "receivedAt" TIMESTAMP(3),
    "providerMetadata" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EmailMessage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SalesSequence" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "status" "SalesSequenceStatus" NOT NULL DEFAULT 'DRAFT',
    "definition" JSONB NOT NULL,
    "ownerId" TEXT,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SalesSequence_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SalesSequenceExecution" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "sequenceId" TEXT NOT NULL,
    "status" "SalesSequenceRunStatus" NOT NULL DEFAULT 'RUNNING',
    "ownerId" TEXT,
    "mailboxId" TEXT,
    "threadId" TEXT,
    "conversationId" TEXT,
    "leadId" TEXT,
    "dealId" TEXT,
    "temporalWorkflowId" TEXT,
    "idempotencyKey" TEXT NOT NULL,
    "currentStepId" TEXT,
    "nextRunAt" TIMESTAMP(3),
    "stopReason" TEXT,
    "input" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "completedAt" TIMESTAMP(3),

    CONSTRAINT "SalesSequenceExecution_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "NextAction" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "sourceKey" TEXT NOT NULL,
    "sourceType" TEXT NOT NULL,
    "sourceId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "status" "NextActionStatus" NOT NULL DEFAULT 'OPEN',
    "priority" INTEGER NOT NULL DEFAULT 0,
    "priorityReason" JSONB,
    "dueAt" TIMESTAMP(3),
    "assigneeId" TEXT,
    "assignedGroupId" TEXT,
    "contactId" TEXT,
    "leadId" TEXT,
    "dealId" TEXT,
    "conversationId" TEXT,
    "threadId" TEXT,
    "snoozedUntil" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "NextAction_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "EmailMailbox_tenantId_userId_syncStatus_idx" ON "EmailMailbox"("tenantId", "userId", "syncStatus");

-- CreateIndex
CREATE INDEX "EmailMailbox_provider_syncStatus_lastSyncedAt_idx" ON "EmailMailbox"("provider", "syncStatus", "lastSyncedAt");

-- CreateIndex
CREATE UNIQUE INDEX "EmailMailbox_tenantId_provider_email_key" ON "EmailMailbox"("tenantId", "provider", "email");

-- CreateIndex
CREATE INDEX "EmailThread_tenantId_mailboxId_lastMessageAt_idx" ON "EmailThread"("tenantId", "mailboxId", "lastMessageAt");

-- CreateIndex
CREATE INDEX "EmailThread_tenantId_contactId_idx" ON "EmailThread"("tenantId", "contactId");

-- CreateIndex
CREATE INDEX "EmailThread_tenantId_leadId_idx" ON "EmailThread"("tenantId", "leadId");

-- CreateIndex
CREATE INDEX "EmailThread_tenantId_dealId_idx" ON "EmailThread"("tenantId", "dealId");

-- CreateIndex
CREATE INDEX "EmailThread_tenantId_associationStatus_idx" ON "EmailThread"("tenantId", "associationStatus");

-- CreateIndex
CREATE UNIQUE INDEX "EmailThread_mailboxId_externalThreadId_key" ON "EmailThread"("mailboxId", "externalThreadId");

-- CreateIndex
CREATE INDEX "EmailMessage_tenantId_threadId_sentAt_idx" ON "EmailMessage"("tenantId", "threadId", "sentAt");

-- CreateIndex
CREATE INDEX "EmailMessage_tenantId_deliveryStatus_createdAt_idx" ON "EmailMessage"("tenantId", "deliveryStatus", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "EmailMessage_mailboxId_providerMessageId_key" ON "EmailMessage"("mailboxId", "providerMessageId");

-- CreateIndex
CREATE INDEX "SalesSequence_tenantId_status_idx" ON "SalesSequence"("tenantId", "status");

-- CreateIndex
CREATE INDEX "SalesSequence_tenantId_ownerId_idx" ON "SalesSequence"("tenantId", "ownerId");

-- CreateIndex
CREATE UNIQUE INDEX "SalesSequenceExecution_temporalWorkflowId_key" ON "SalesSequenceExecution"("temporalWorkflowId");

-- CreateIndex
CREATE UNIQUE INDEX "SalesSequenceExecution_idempotencyKey_key" ON "SalesSequenceExecution"("idempotencyKey");

-- CreateIndex
CREATE INDEX "SalesSequenceExecution_tenantId_status_nextRunAt_idx" ON "SalesSequenceExecution"("tenantId", "status", "nextRunAt");

-- CreateIndex
CREATE INDEX "SalesSequenceExecution_sequenceId_status_idx" ON "SalesSequenceExecution"("sequenceId", "status");

-- CreateIndex
CREATE INDEX "SalesSequenceExecution_tenantId_leadId_status_idx" ON "SalesSequenceExecution"("tenantId", "leadId", "status");

-- CreateIndex
CREATE INDEX "SalesSequenceExecution_tenantId_dealId_status_idx" ON "SalesSequenceExecution"("tenantId", "dealId", "status");

-- CreateIndex
CREATE INDEX "NextAction_tenantId_assigneeId_status_dueAt_priority_idx" ON "NextAction"("tenantId", "assigneeId", "status", "dueAt", "priority");

-- CreateIndex
CREATE INDEX "NextAction_tenantId_assignedGroupId_status_dueAt_priority_idx" ON "NextAction"("tenantId", "assignedGroupId", "status", "dueAt", "priority");

-- CreateIndex
CREATE INDEX "NextAction_tenantId_status_dueAt_priority_idx" ON "NextAction"("tenantId", "status", "dueAt", "priority");

-- CreateIndex
CREATE INDEX "NextAction_tenantId_leadId_idx" ON "NextAction"("tenantId", "leadId");

-- CreateIndex
CREATE INDEX "NextAction_tenantId_dealId_idx" ON "NextAction"("tenantId", "dealId");

-- CreateIndex
CREATE UNIQUE INDEX "NextAction_tenantId_sourceKey_key" ON "NextAction"("tenantId", "sourceKey");

-- CreateIndex
CREATE INDEX "Conversation_tenantId_controlMode_assigneeId_status_idx" ON "Conversation"("tenantId", "controlMode", "assigneeId", "status");

-- CreateIndex
CREATE INDEX "Conversation_tenantId_assignedGroupId_status_idx" ON "Conversation"("tenantId", "assignedGroupId", "status");

-- CreateIndex
CREATE INDEX "Conversation_tenantId_contactId_idx" ON "Conversation"("tenantId", "contactId");

-- CreateIndex
CREATE INDEX "Conversation_tenantId_leadId_idx" ON "Conversation"("tenantId", "leadId");

-- CreateIndex
CREATE INDEX "Conversation_tenantId_dealId_idx" ON "Conversation"("tenantId", "dealId");

-- AddForeignKey
ALTER TABLE "Conversation" ADD CONSTRAINT "Conversation_assigneeId_fkey" FOREIGN KEY ("assigneeId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Conversation" ADD CONSTRAINT "Conversation_assignedGroupId_fkey" FOREIGN KEY ("assignedGroupId") REFERENCES "UserGroup"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Conversation" ADD CONSTRAINT "Conversation_contactId_fkey" FOREIGN KEY ("contactId") REFERENCES "Contact"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Conversation" ADD CONSTRAINT "Conversation_leadId_fkey" FOREIGN KEY ("leadId") REFERENCES "Lead"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Conversation" ADD CONSTRAINT "Conversation_dealId_fkey" FOREIGN KEY ("dealId") REFERENCES "Deal"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmailMailbox" ADD CONSTRAINT "EmailMailbox_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmailMailbox" ADD CONSTRAINT "EmailMailbox_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmailThread" ADD CONSTRAINT "EmailThread_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmailThread" ADD CONSTRAINT "EmailThread_mailboxId_fkey" FOREIGN KEY ("mailboxId") REFERENCES "EmailMailbox"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmailThread" ADD CONSTRAINT "EmailThread_contactId_fkey" FOREIGN KEY ("contactId") REFERENCES "Contact"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmailThread" ADD CONSTRAINT "EmailThread_leadId_fkey" FOREIGN KEY ("leadId") REFERENCES "Lead"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmailThread" ADD CONSTRAINT "EmailThread_dealId_fkey" FOREIGN KEY ("dealId") REFERENCES "Deal"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmailThread" ADD CONSTRAINT "EmailThread_conversationId_fkey" FOREIGN KEY ("conversationId") REFERENCES "Conversation"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmailMessage" ADD CONSTRAINT "EmailMessage_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmailMessage" ADD CONSTRAINT "EmailMessage_mailboxId_fkey" FOREIGN KEY ("mailboxId") REFERENCES "EmailMailbox"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmailMessage" ADD CONSTRAINT "EmailMessage_threadId_fkey" FOREIGN KEY ("threadId") REFERENCES "EmailThread"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SalesSequence" ADD CONSTRAINT "SalesSequence_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SalesSequence" ADD CONSTRAINT "SalesSequence_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SalesSequence" ADD CONSTRAINT "SalesSequence_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SalesSequenceExecution" ADD CONSTRAINT "SalesSequenceExecution_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SalesSequenceExecution" ADD CONSTRAINT "SalesSequenceExecution_sequenceId_fkey" FOREIGN KEY ("sequenceId") REFERENCES "SalesSequence"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SalesSequenceExecution" ADD CONSTRAINT "SalesSequenceExecution_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SalesSequenceExecution" ADD CONSTRAINT "SalesSequenceExecution_mailboxId_fkey" FOREIGN KEY ("mailboxId") REFERENCES "EmailMailbox"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SalesSequenceExecution" ADD CONSTRAINT "SalesSequenceExecution_threadId_fkey" FOREIGN KEY ("threadId") REFERENCES "EmailThread"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SalesSequenceExecution" ADD CONSTRAINT "SalesSequenceExecution_conversationId_fkey" FOREIGN KEY ("conversationId") REFERENCES "Conversation"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SalesSequenceExecution" ADD CONSTRAINT "SalesSequenceExecution_leadId_fkey" FOREIGN KEY ("leadId") REFERENCES "Lead"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SalesSequenceExecution" ADD CONSTRAINT "SalesSequenceExecution_dealId_fkey" FOREIGN KEY ("dealId") REFERENCES "Deal"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "NextAction" ADD CONSTRAINT "NextAction_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "NextAction" ADD CONSTRAINT "NextAction_assigneeId_fkey" FOREIGN KEY ("assigneeId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "NextAction" ADD CONSTRAINT "NextAction_contactId_fkey" FOREIGN KEY ("contactId") REFERENCES "Contact"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "NextAction" ADD CONSTRAINT "NextAction_leadId_fkey" FOREIGN KEY ("leadId") REFERENCES "Lead"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "NextAction" ADD CONSTRAINT "NextAction_dealId_fkey" FOREIGN KEY ("dealId") REFERENCES "Deal"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "NextAction" ADD CONSTRAINT "NextAction_conversationId_fkey" FOREIGN KEY ("conversationId") REFERENCES "Conversation"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "NextAction" ADD CONSTRAINT "NextAction_threadId_fkey" FOREIGN KEY ("threadId") REFERENCES "EmailThread"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "NextAction" ADD CONSTRAINT "NextAction_assignedGroupId_fkey" FOREIGN KEY ("assignedGroupId") REFERENCES "UserGroup"("id") ON DELETE SET NULL ON UPDATE CASCADE;
