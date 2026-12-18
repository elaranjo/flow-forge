-- CreateEnum
CREATE TYPE "DealImportDecision" AS ENUM ('CREATE', 'IGNORE', 'UPDATE');

-- CreateEnum
CREATE TYPE "DealImportRowStatus" AS ENUM ('READY', 'INVALID', 'PROCESSING', 'APPLIED', 'FAILED');

-- CreateEnum
CREATE TYPE "DealCloseDateProvenance" AS ENUM ('NATIVE', 'IMPORTED_VERIFIED', 'IMPORTED_UNVERIFIED');

-- AlterTable
ALTER TABLE "Deal" ADD COLUMN     "closeDateProvenance" "DealCloseDateProvenance" NOT NULL DEFAULT 'NATIVE',
ADD COLUMN     "importBatchId" TEXT;

-- AlterTable
ALTER TABLE "DealOutcomeEvent" ADD COLUMN     "closeDateProvenance" "DealCloseDateProvenance" NOT NULL DEFAULT 'NATIVE';

-- CreateTable
CREATE TABLE "DealImportBatch" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "createdById" TEXT,
    "filename" TEXT NOT NULL,
    "contentHash" TEXT NOT NULL,
    "idempotencyKey" TEXT NOT NULL,
    "status" "LeadImportBatchStatus" NOT NULL DEFAULT 'PREVIEW_READY',
    "fieldMapping" JSONB NOT NULL,
    "closeDateSourceAttested" BOOLEAN NOT NULL DEFAULT false,
    "closeDateSourceName" TEXT,
    "result" JSONB,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "confirmedAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DealImportBatch_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DealImportRow" (
    "id" TEXT NOT NULL,
    "batchId" TEXT NOT NULL,
    "lineNumber" INTEGER NOT NULL,
    "sourceValues" JSONB NOT NULL,
    "mappedValues" JSONB NOT NULL,
    "decision" "DealImportDecision",
    "status" "DealImportRowStatus" NOT NULL DEFAULT 'READY',
    "error" TEXT,
    "dealId" TEXT,
    "processingAt" TIMESTAMP(3),
    "result" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DealImportRow_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "DealImportBatch_tenantId_status_createdAt_idx" ON "DealImportBatch"("tenantId", "status", "createdAt");

-- CreateIndex
CREATE INDEX "DealImportBatch_expiresAt_idx" ON "DealImportBatch"("expiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "DealImportBatch_tenantId_idempotencyKey_key" ON "DealImportBatch"("tenantId", "idempotencyKey");

-- CreateIndex
CREATE INDEX "DealImportRow_batchId_status_idx" ON "DealImportRow"("batchId", "status");

-- CreateIndex
CREATE INDEX "DealImportRow_dealId_idx" ON "DealImportRow"("dealId");

-- CreateIndex
CREATE UNIQUE INDEX "DealImportRow_batchId_lineNumber_key" ON "DealImportRow"("batchId", "lineNumber");

-- AddForeignKey
ALTER TABLE "DealImportBatch" ADD CONSTRAINT "DealImportBatch_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DealImportBatch" ADD CONSTRAINT "DealImportBatch_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DealImportRow" ADD CONSTRAINT "DealImportRow_batchId_fkey" FOREIGN KEY ("batchId") REFERENCES "DealImportBatch"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DealImportRow" ADD CONSTRAINT "DealImportRow_dealId_fkey" FOREIGN KEY ("dealId") REFERENCES "Deal"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Deal" ADD CONSTRAINT "Deal_importBatchId_fkey" FOREIGN KEY ("importBatchId") REFERENCES "DealImportBatch"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- RenameIndex
ALTER INDEX "customer_timeline_entries_tenantId_contact_id_occurred_at_id_id" RENAME TO "customer_timeline_entries_tenantId_contact_id_occurred_at_i_idx";
