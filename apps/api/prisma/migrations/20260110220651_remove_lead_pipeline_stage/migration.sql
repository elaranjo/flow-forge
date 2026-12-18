/*
  Warnings:

  - You are about to drop the column `pipelineStageId` on the `Lead` table. All the data in the column will be lost.

*/
-- DropForeignKey
ALTER TABLE "Lead" DROP CONSTRAINT "Lead_pipelineStageId_fkey";

-- AlterTable
ALTER TABLE "Lead" DROP COLUMN "pipelineStageId";
