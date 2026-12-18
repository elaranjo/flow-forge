-- CreateEnum
CREATE TYPE "AuditLogSeverity" AS ENUM ('INFO', 'WARNING', 'ERROR', 'CRITICAL');

-- AlterTable
ALTER TABLE "AuditLog" ADD COLUMN "severity" "AuditLogSeverity" NOT NULL DEFAULT 'INFO',
ADD COLUMN "gdprRelevant" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "soc2Relevant" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "expiresAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "AuditLogRetentionPolicy" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "defaultRetentionDays" INTEGER NOT NULL DEFAULT 90,
    "gdprRetentionDays" INTEGER NOT NULL DEFAULT 365,
    "soc2RetentionDays" INTEGER NOT NULL DEFAULT 2555,
    "autoDeleteEnabled" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AuditLogRetentionPolicy_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "AuditLog_severity_idx" ON "AuditLog"("severity");

-- CreateIndex
CREATE INDEX "AuditLog_expiresAt_idx" ON "AuditLog"("expiresAt");

-- CreateIndex
CREATE INDEX "AuditLog_gdprRelevant_idx" ON "AuditLog"("gdprRelevant");

-- CreateIndex
CREATE INDEX "AuditLog_soc2Relevant_idx" ON "AuditLog"("soc2Relevant");

-- CreateIndex
CREATE UNIQUE INDEX "AuditLogRetentionPolicy_tenantId_key" ON "AuditLogRetentionPolicy"("tenantId");

-- CreateIndex
CREATE INDEX "AuditLogRetentionPolicy_tenantId_idx" ON "AuditLogRetentionPolicy"("tenantId");

-- AddForeignKey
ALTER TABLE "AuditLogRetentionPolicy" ADD CONSTRAINT "AuditLogRetentionPolicy_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;
