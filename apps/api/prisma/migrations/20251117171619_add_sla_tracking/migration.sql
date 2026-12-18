-- AlterTable
ALTER TABLE "Task" ADD COLUMN     "priority" TEXT DEFAULT 'MEDIUM',
ADD COLUMN     "slaHours" INTEGER,
ADD COLUMN     "slaViolated" BOOLEAN NOT NULL DEFAULT false;
