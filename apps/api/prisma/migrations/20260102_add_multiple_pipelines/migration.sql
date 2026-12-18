-- CreateTable Pipeline
CREATE TABLE "Pipeline" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "isDefault" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Pipeline_pkey" PRIMARY KEY ("id")
);

-- AlterTable PipelineStage - Add pipelineId and remove tenantId
ALTER TABLE "PipelineStage" ADD COLUMN "pipelineId" TEXT;

-- Migrate existing pipeline stages to first pipeline for each tenant
-- First, create a default pipeline for each tenant that has stages
INSERT INTO "Pipeline" ("id", "name", "tenantId", "isDefault", "createdAt", "updatedAt")
SELECT 
    CONCAT('pipeline_', "tenantId", '_', FLOOR(EXTRACT(EPOCH FROM NOW()))),
    'Default Pipeline',
    "tenantId",
    true,
    NOW(),
    NOW()
FROM (
    SELECT DISTINCT "tenantId" FROM "PipelineStage"
) t
ON CONFLICT DO NOTHING;

-- Update PipelineStage to reference the pipeline
UPDATE "PipelineStage" ps
SET "pipelineId" = (
    SELECT "id" FROM "Pipeline" p 
    WHERE p."tenantId" = ps."tenantId" 
    LIMIT 1
)
WHERE ps."pipelineId" IS NULL;

-- Make pipelineId NOT NULL
ALTER TABLE "PipelineStage" ALTER COLUMN "pipelineId" SET NOT NULL;

-- Drop old constraints and add new ones
ALTER TABLE "PipelineStage" DROP CONSTRAINT IF EXISTS "PipelineStage_tenantId_name_key";
ALTER TABLE "PipelineStage" DROP CONSTRAINT IF EXISTS "PipelineStage_tenantId_order_key";
ALTER TABLE "PipelineStage" DROP COLUMN "tenantId";

-- Add foreign key and new constraints
ALTER TABLE "PipelineStage" ADD CONSTRAINT "PipelineStage_pipelineId_fkey" FOREIGN KEY ("pipelineId") REFERENCES "Pipeline"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "PipelineStage" ADD CONSTRAINT "PipelineStage_pipelineId_name_key" UNIQUE("pipelineId", "name");
ALTER TABLE "PipelineStage" ADD CONSTRAINT "PipelineStage_pipelineId_order_key" UNIQUE("pipelineId", "order");

-- Add index for pipelineId
CREATE INDEX "PipelineStage_pipelineId_idx" ON "PipelineStage"("pipelineId");

-- Add foreign key and constraints for Pipeline
ALTER TABLE "Pipeline" ADD CONSTRAINT "Pipeline_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "Pipeline" ADD CONSTRAINT "Pipeline_tenantId_name_key" UNIQUE("tenantId", "name");
CREATE INDEX "Pipeline_tenantId_idx" ON "Pipeline"("tenantId");
