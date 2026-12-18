-- CreateEnum
CREATE TYPE "TenantPlan" AS ENUM ('ESSENTIAL', 'PRO', 'ENTERPRISE');

-- AlterTable
ALTER TABLE "Tenant" ADD COLUMN     "plan" "TenantPlan" NOT NULL DEFAULT 'ESSENTIAL';
