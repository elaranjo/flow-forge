-- AlterTable
ALTER TABLE "AgentSession" ADD COLUMN     "context" JSONB,
ADD COLUMN     "language" TEXT DEFAULT 'en';

-- AlterTable
ALTER TABLE "Tenant" ADD COLUMN     "language" TEXT DEFAULT 'en';
