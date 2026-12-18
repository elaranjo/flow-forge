CREATE TYPE "CompanySalesActionType" AS ENUM ('CREATE_TASK', 'SEND_EMAIL');
CREATE TYPE "CompanySalesActionStatus" AS ENUM (
  'PROPOSED',
  'EDITED',
  'CONFIRMED',
  'EXECUTING',
  'COMPLETED',
  'FAILED',
  'UNCERTAIN',
  'DISMISSED'
);
CREATE TYPE "CompanySalesActionAuditType" AS ENUM (
  'PROPOSED',
  'EDITED',
  'CONFIRMED',
  'DISMISSED',
  'EXECUTION_STARTED',
  'COMPLETED',
  'FAILED',
  'UNCERTAIN'
);

CREATE TABLE "CompanySalesInsight" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL,
  "companyId" TEXT NOT NULL,
  "generatedByUserId" TEXT NOT NULL,
  "inputFingerprint" TEXT NOT NULL,
  "sourceManifest" JSONB NOT NULL,
  "coverage" JSONB NOT NULL,
  "content" JSONB NOT NULL,
  "modelProvider" TEXT,
  "modelName" TEXT,
  "generatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "CompanySalesInsight_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "CompanySalesInsight_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "CompanySalesInsight_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "CompanySalesInsight_generatedByUserId_fkey" FOREIGN KEY ("generatedByUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE TABLE "CompanySalesActionProposal" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL,
  "companyId" TEXT NOT NULL,
  "dealId" TEXT NOT NULL,
  "insightId" TEXT NOT NULL,
  "createdByUserId" TEXT NOT NULL,
  "decidedByUserId" TEXT,
  "actionType" "CompanySalesActionType" NOT NULL,
  "status" "CompanySalesActionStatus" NOT NULL DEFAULT 'PROPOSED',
  "evidenceIds" JSONB NOT NULL,
  "originalPayload" JSONB NOT NULL,
  "proposedPayload" JSONB NOT NULL,
  "approvedPayload" JSONB,
  "idempotencyKey" TEXT NOT NULL,
  "executionResult" JSONB,
  "decidedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "CompanySalesActionProposal_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "CompanySalesActionProposal_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "CompanySalesActionProposal_companyId_fkey" FOREIGN KEY ("companyId") REFERENCES "Company"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "CompanySalesActionProposal_dealId_fkey" FOREIGN KEY ("dealId") REFERENCES "Deal"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "CompanySalesActionProposal_insightId_fkey" FOREIGN KEY ("insightId") REFERENCES "CompanySalesInsight"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "CompanySalesActionProposal_createdByUserId_fkey" FOREIGN KEY ("createdByUserId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "CompanySalesActionProposal_decidedByUserId_fkey" FOREIGN KEY ("decidedByUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE TABLE "CompanySalesActionAudit" (
  "id" TEXT NOT NULL,
  "tenantId" TEXT NOT NULL,
  "proposalId" TEXT NOT NULL,
  "actorUserId" TEXT,
  "eventType" "CompanySalesActionAuditType" NOT NULL,
  "payload" JSONB,
  "result" JSONB,
  "occurredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "CompanySalesActionAudit_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "CompanySalesActionAudit_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "CompanySalesActionAudit_proposalId_fkey" FOREIGN KEY ("proposalId") REFERENCES "CompanySalesActionProposal"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "CompanySalesActionAudit_actorUserId_fkey" FOREIGN KEY ("actorUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

ALTER TABLE "Task" ADD COLUMN "salesActionProposalId" TEXT;
ALTER TABLE "Task" ADD CONSTRAINT "Task_salesActionProposalId_fkey" FOREIGN KEY ("salesActionProposalId") REFERENCES "CompanySalesActionProposal"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE UNIQUE INDEX "CompanySalesActionProposal_tenantId_idempotencyKey_key" ON "CompanySalesActionProposal"("tenantId", "idempotencyKey");
CREATE INDEX "CompanySalesInsight_tenantId_companyId_generatedAt_idx" ON "CompanySalesInsight"("tenantId", "companyId", "generatedAt");
CREATE INDEX "CompanySalesInsight_tenantId_companyId_inputFingerprint_idx" ON "CompanySalesInsight"("tenantId", "companyId", "inputFingerprint");
CREATE INDEX "CompanySalesActionProposal_tenantId_companyId_createdAt_idx" ON "CompanySalesActionProposal"("tenantId", "companyId", "createdAt");
CREATE INDEX "CompanySalesActionProposal_tenantId_dealId_status_idx" ON "CompanySalesActionProposal"("tenantId", "dealId", "status");
CREATE INDEX "CompanySalesActionProposal_tenantId_insightId_idx" ON "CompanySalesActionProposal"("tenantId", "insightId");
CREATE INDEX "CompanySalesActionAudit_tenantId_proposalId_occurredAt_idx" ON "CompanySalesActionAudit"("tenantId", "proposalId", "occurredAt");
CREATE INDEX "CompanySalesActionAudit_tenantId_eventType_occurredAt_idx" ON "CompanySalesActionAudit"("tenantId", "eventType", "occurredAt");
CREATE UNIQUE INDEX "Task_salesActionProposalId_key" ON "Task"("salesActionProposalId");
