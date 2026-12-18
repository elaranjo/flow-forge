-- AlterEnum
ALTER TYPE "LeadStatus" ADD VALUE 'REJECTED';

-- AlterTable
ALTER TABLE "Lead" ADD COLUMN     "pipelineStageId" TEXT;

-- AddForeignKey
ALTER TABLE "Lead" ADD CONSTRAINT "Lead_pipelineStageId_fkey" FOREIGN KEY ("pipelineStageId") REFERENCES "PipelineStage"("id") ON DELETE SET NULL ON UPDATE CASCADE;
