-- CreateEnum
CREATE TYPE "WorkflowUserTaskStatus" AS ENUM ('PENDING', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "WorkflowAlertType" AS ENUM ('ERROR_RATE', 'SUCCESS_RATE', 'EXECUTION_DURATION', 'EXECUTION_FAILED', 'EXECUTION_COUNT');

-- CreateEnum
CREATE TYPE "WorkflowAlertSeverity" AS ENUM ('INFO', 'WARNING', 'CRITICAL');

-- CreateEnum
CREATE TYPE "WorkflowAlertChannel" AS ENUM ('EMAIL', 'SLACK', 'WEBHOOK');

-- AlterEnum
ALTER TYPE "WorkflowExecutionStatus" ADD VALUE 'PAUSED';

-- CreateTable
CREATE TABLE "WorkflowUserTask" (
    "id" TEXT NOT NULL,
    "executionId" TEXT NOT NULL,
    "nodeId" TEXT NOT NULL,
    "nodeName" TEXT NOT NULL,
    "status" "WorkflowUserTaskStatus" NOT NULL DEFAULT 'PENDING',
    "assignedTo" TEXT,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "formData" JSONB,
    "result" JSONB,
    "dueDate" TIMESTAMP(3),
    "startedAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WorkflowUserTask_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WorkflowAlert" (
    "id" TEXT NOT NULL,
    "workflowId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "type" "WorkflowAlertType" NOT NULL,
    "severity" "WorkflowAlertSeverity" NOT NULL DEFAULT 'WARNING',
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "threshold" DOUBLE PRECISION NOT NULL,
    "timeWindow" INTEGER NOT NULL,
    "channels" "WorkflowAlertChannel"[],
    "emailTo" TEXT[],
    "slackWebhook" TEXT,
    "webhookUrl" TEXT,
    "lastTriggered" TIMESTAMP(3),
    "triggerCount" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WorkflowAlert_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "WorkflowUserTask_executionId_status_idx" ON "WorkflowUserTask"("executionId", "status");

-- CreateIndex
CREATE INDEX "WorkflowUserTask_assignedTo_status_idx" ON "WorkflowUserTask"("assignedTo", "status");

-- CreateIndex
CREATE INDEX "WorkflowUserTask_status_dueDate_idx" ON "WorkflowUserTask"("status", "dueDate");

-- CreateIndex
CREATE INDEX "WorkflowAlert_workflowId_enabled_idx" ON "WorkflowAlert"("workflowId", "enabled");

-- CreateIndex
CREATE INDEX "WorkflowAlert_enabled_lastTriggered_idx" ON "WorkflowAlert"("enabled", "lastTriggered");

-- AddForeignKey
ALTER TABLE "WorkflowUserTask" ADD CONSTRAINT "WorkflowUserTask_executionId_fkey" FOREIGN KEY ("executionId") REFERENCES "WorkflowExecution"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkflowUserTask" ADD CONSTRAINT "WorkflowUserTask_assignedTo_fkey" FOREIGN KEY ("assignedTo") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WorkflowAlert" ADD CONSTRAINT "WorkflowAlert_workflowId_fkey" FOREIGN KEY ("workflowId") REFERENCES "Workflow"("id") ON DELETE CASCADE ON UPDATE CASCADE;
