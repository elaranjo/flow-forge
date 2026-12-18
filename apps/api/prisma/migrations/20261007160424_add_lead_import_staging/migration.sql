-- CreateEnum
CREATE TYPE "LeadImportBatchStatus" AS ENUM ('PREVIEW_READY', 'CONFIRMED', 'PROCESSING', 'COMPLETED', 'FAILED', 'EXPIRED');

-- CreateEnum
CREATE TYPE "LeadImportRowStatus" AS ENUM ('READY', 'INVALID', 'APPLIED', 'FAILED');

-- CreateEnum
CREATE TYPE "LeadImportDecision" AS ENUM ('CREATE', 'IGNORE', 'UPDATE', 'MERGE');

-- CreateTable
CREATE TABLE "LeadImportBatch" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "createdById" TEXT,
    "filename" TEXT NOT NULL,
    "contentHash" TEXT NOT NULL,
    "idempotencyKey" TEXT NOT NULL,
    "status" "LeadImportBatchStatus" NOT NULL DEFAULT 'PREVIEW_READY',
    "fieldMapping" JSONB NOT NULL,
    "result" JSONB,
    "jobId" TEXT,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "confirmedAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LeadImportBatch_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LeadImportRow" (
    "id" TEXT NOT NULL,
    "batchId" TEXT NOT NULL,
    "lineNumber" INTEGER NOT NULL,
    "sourceValues" JSONB NOT NULL,
    "mappedValues" JSONB NOT NULL,
    "candidateLeadId" TEXT,
    "targetLeadId" TEXT,
    "decision" "LeadImportDecision",
    "status" "LeadImportRowStatus" NOT NULL DEFAULT 'READY',
    "error" TEXT,
    "result" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "LeadImportRow_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "LeadImportBatch_tenantId_status_createdAt_idx" ON "LeadImportBatch"("tenantId", "status", "createdAt");

-- CreateIndex
CREATE INDEX "LeadImportBatch_expiresAt_idx" ON "LeadImportBatch"("expiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "LeadImportBatch_tenantId_idempotencyKey_key" ON "LeadImportBatch"("tenantId", "idempotencyKey");

-- CreateIndex
CREATE INDEX "LeadImportRow_batchId_status_idx" ON "LeadImportRow"("batchId", "status");

-- CreateIndex
CREATE INDEX "LeadImportRow_candidateLeadId_idx" ON "LeadImportRow"("candidateLeadId");

-- CreateIndex
CREATE INDEX "LeadImportRow_targetLeadId_idx" ON "LeadImportRow"("targetLeadId");

-- CreateIndex
CREATE UNIQUE INDEX "LeadImportRow_batchId_lineNumber_key" ON "LeadImportRow"("batchId", "lineNumber");

-- AddForeignKey
ALTER TABLE "LeadImportBatch" ADD CONSTRAINT "LeadImportBatch_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LeadImportBatch" ADD CONSTRAINT "LeadImportBatch_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LeadImportRow" ADD CONSTRAINT "LeadImportRow_batchId_fkey" FOREIGN KEY ("batchId") REFERENCES "LeadImportBatch"("id") ON DELETE CASCADE ON UPDATE CASCADE;
