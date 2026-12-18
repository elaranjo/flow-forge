CREATE TYPE "TemporalCommandType" AS ENUM ('START', 'SIGNAL', 'CANCEL');

CREATE TYPE "TemporalCommandStatus" AS ENUM ('QUEUED', 'PROCESSING', 'RETRY', 'COMPLETED', 'DEAD_LETTER');

ALTER TYPE "WorkflowExecutionStatus" ADD VALUE 'QUEUED';
ALTER TYPE "SalesSequenceRunStatus" ADD VALUE 'QUEUED';

CREATE TABLE "temporal_commands" (
    "id" TEXT NOT NULL,
    "sequence" SERIAL NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "workflow_id" VARCHAR(255) NOT NULL,
    "command_type" "TemporalCommandType" NOT NULL,
    "signal_name" VARCHAR(120),
    "payload" JSONB,
    "idempotency_key" VARCHAR(255) NOT NULL,
    "status" "TemporalCommandStatus" NOT NULL DEFAULT 'QUEUED',
    "attempt_count" INTEGER NOT NULL DEFAULT 0,
    "next_attempt_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lease_until" TIMESTAMP(3),
    "last_error_code" VARCHAR(100),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "processed_at" TIMESTAMP(3),

    CONSTRAINT "temporal_commands_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "temporal_commands_idempotency_key_key" ON "temporal_commands"("idempotency_key");
CREATE INDEX "temporal_commands_status_next_attempt_at_sequence_idx" ON "temporal_commands"("status", "next_attempt_at", "sequence");
CREATE INDEX "temporal_commands_workflow_id_sequence_idx" ON "temporal_commands"("workflow_id", "sequence");
CREATE INDEX "temporal_commands_tenant_id_created_at_idx" ON "temporal_commands"("tenant_id", "created_at");

ALTER TABLE "temporal_commands" ADD CONSTRAINT "temporal_commands_tenant_id_fkey"
FOREIGN KEY ("tenant_id") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;
