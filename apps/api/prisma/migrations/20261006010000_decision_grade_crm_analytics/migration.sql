-- CreateEnum
CREATE TYPE "DealForecastCategory" AS ENUM ('PIPELINE', 'BEST_CASE', 'COMMIT');

-- CreateEnum
CREATE TYPE "RevenueTargetScope" AS ENUM ('TENANT', 'PIPELINE', 'OWNER', 'TEAM');

-- AlterTable
ALTER TABLE "Tenant" ADD COLUMN     "default_currency_code" VARCHAR(3),
ADD COLUMN     "reporting_timezone" TEXT NOT NULL DEFAULT 'America/Sao_Paulo';

-- AlterTable
ALTER TABLE "PipelineStage" ADD COLUMN     "aging_threshold_days" INTEGER,
ADD COLUMN     "win_probability" DECIMAL(5,4) NOT NULL DEFAULT 0,
ADD COLUMN     "win_probability_configured" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "Deal" ADD COLUMN     "closedAt" TIMESTAMP(3),
ADD COLUMN     "currencyCode" VARCHAR(3),
ADD COLUMN     "expectedCloseAt" DATE,
ADD COLUMN     "forecastCategory" "DealForecastCategory" NOT NULL DEFAULT 'PIPELINE',
ALTER COLUMN "value" SET DATA TYPE DECIMAL(20,4);

CREATE INDEX "Deal_tenantId_status_expectedCloseAt_currencyCode_idx" ON "Deal"("tenantId", "status", "expectedCloseAt", "currencyCode");
CREATE INDEX "Deal_tenantId_ownerId_status_idx" ON "Deal"("tenantId", "ownerId", "status");

-- Existing floating-point values are cast to four decimal places. No source value is dropped;
-- legacy rows keep a null currency until a tenant manager explicitly resolves it.
COMMENT ON COLUMN "Deal"."value" IS 'Monetary amount stored at four decimal places; preexisting values were cast from the former floating-point column.';
COMMENT ON COLUMN "Deal"."currencyCode" IS 'ISO 4217 currency. Existing rows intentionally remain null until explicitly resolved by a tenant manager.';
COMMENT ON COLUMN "PipelineStage"."win_probability_configured" IS 'False means the numeric placeholder is not an observed/configured probability and must not be used in weighted forecasts.';

-- CreateTable
CREATE TABLE "RevenueTarget" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "scope" "RevenueTargetScope" NOT NULL,
    "pipeline_id" TEXT,
    "owner_id" TEXT,
    "group_id" TEXT,
    "period_start" DATE NOT NULL,
    "period_end" DATE NOT NULL,
    "amount" DECIMAL(20,4) NOT NULL,
    "currency_code" VARCHAR(3) NOT NULL,
    "effective_from" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "effective_to" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_by_user_id" TEXT,

    CONSTRAINT "RevenueTarget_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ForecastSnapshot" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "captured_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "capture_week_start" DATE NOT NULL,
    "period_start" TIMESTAMP(3) NOT NULL,
    "period_end" TIMESTAMP(3) NOT NULL,
    "horizon_days" INTEGER NOT NULL,
    "currency_code" VARCHAR(3) NOT NULL,
    "scope_key" TEXT NOT NULL DEFAULT 'TENANT',
    "total_open_value" DECIMAL(20,4) NOT NULL DEFAULT 0,
    "weighted_value" DECIMAL(20,4) NOT NULL DEFAULT 0,
    "entry_count" INTEGER NOT NULL DEFAULT 0,
    "eligible_deal_count" INTEGER NOT NULL DEFAULT 0,
    "missing_expected_close_count" INTEGER NOT NULL DEFAULT 0,
    "missing_stage_probability_count" INTEGER NOT NULL DEFAULT 0,
    "input_coverage" DECIMAL(5,4) NOT NULL DEFAULT 0,
    "baseline_value" DECIMAL(20,4),

    CONSTRAINT "ForecastSnapshot_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ForecastSnapshotEntry" (
    "id" TEXT NOT NULL,
    "snapshot_id" TEXT NOT NULL,
    "deal_id" TEXT NOT NULL,
    "deal_title" TEXT NOT NULL,
    "owner_id" TEXT,
    "pipeline_id" TEXT,
    "stage_id" TEXT,
    "expected_close_at" DATE,
    "amount" DECIMAL(20,4) NOT NULL,
    "currency_code" VARCHAR(3),
    "stage_probability" DECIMAL(5,4),
    "forecast_category" "DealForecastCategory" NOT NULL,
    "weighted_amount" DECIMAL(20,4),
    "status" "DealStatus" NOT NULL,

    CONSTRAINT "ForecastSnapshotEntry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DealOutcomeEvent" (
    "id" BIGSERIAL NOT NULL,
    "dealId" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "fromStatus" "DealStatus",
    "toStatus" "DealStatus" NOT NULL,
    "outcome_amount" DECIMAL(20,4) NOT NULL DEFAULT 0,
    "currency_code" VARCHAR(3),
    "actorUserId" TEXT,
    "occurredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DealOutcomeEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LeadConversionEvent" (
    "id" BIGSERIAL NOT NULL,
    "lead_id" TEXT NOT NULL,
    "deal_id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "actor_user_id" TEXT,
    "converted_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LeadConversionEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DealExpectedCloseEvent" (
    "id" BIGSERIAL NOT NULL,
    "deal_id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "from_expected_close_at" DATE,
    "to_expected_close_at" DATE,
    "actor_user_id" TEXT,
    "occurred_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DealExpectedCloseEvent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "RevenueTarget_tenantId_period_start_period_end_scope_idx" ON "RevenueTarget"("tenantId", "period_start", "period_end", "scope");

-- CreateIndex
CREATE INDEX "RevenueTarget_tenantId_effective_from_effective_to_idx" ON "RevenueTarget"("tenantId", "effective_from", "effective_to");

-- CreateIndex
CREATE INDEX "ForecastSnapshot_tenant_id_captured_at_idx" ON "ForecastSnapshot"("tenant_id", "captured_at");

-- CreateIndex
CREATE INDEX "ForecastSnapshot_tenant_id_period_start_period_end_idx" ON "ForecastSnapshot"("tenant_id", "period_start", "period_end");

-- CreateIndex
CREATE UNIQUE INDEX "ForecastSnapshot_tenant_id_capture_week_start_period_start__key" ON "ForecastSnapshot"("tenant_id", "capture_week_start", "period_start", "period_end", "horizon_days", "currency_code", "scope_key");

-- CreateIndex
CREATE INDEX "ForecastSnapshotEntry_snapshot_id_idx" ON "ForecastSnapshotEntry"("snapshot_id");

-- CreateIndex
CREATE INDEX "ForecastSnapshotEntry_deal_id_idx" ON "ForecastSnapshotEntry"("deal_id");

-- CreateIndex
CREATE INDEX "DealOutcomeEvent_dealId_occurredAt_idx" ON "DealOutcomeEvent"("dealId", "occurredAt");

-- CreateIndex
CREATE INDEX "DealOutcomeEvent_tenantId_occurredAt_idx" ON "DealOutcomeEvent"("tenantId", "occurredAt");

-- CreateIndex
CREATE INDEX "DealOutcomeEvent_tenantId_toStatus_occurredAt_idx" ON "DealOutcomeEvent"("tenantId", "toStatus", "occurredAt");

CREATE INDEX "DealOutcomeEvent_tenantId_toStatus_currency_code_occurredAt_idx" ON "DealOutcomeEvent"("tenantId", "toStatus", "currency_code", "occurredAt");

-- CreateIndex
CREATE INDEX "LeadConversionEvent_tenant_id_converted_at_idx" ON "LeadConversionEvent"("tenant_id", "converted_at");

-- CreateIndex
CREATE INDEX "LeadConversionEvent_tenant_id_lead_id_idx" ON "LeadConversionEvent"("tenant_id", "lead_id");

-- CreateIndex
CREATE UNIQUE INDEX "LeadConversionEvent_lead_id_key" ON "LeadConversionEvent"("lead_id");

-- CreateIndex
CREATE INDEX "DealExpectedCloseEvent_tenant_id_occurred_at_idx" ON "DealExpectedCloseEvent"("tenant_id", "occurred_at");

-- CreateIndex
CREATE INDEX "DealExpectedCloseEvent_deal_id_occurred_at_idx" ON "DealExpectedCloseEvent"("deal_id", "occurred_at");

-- AddForeignKey
ALTER TABLE "RevenueTarget" ADD CONSTRAINT "RevenueTarget_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ForecastSnapshot" ADD CONSTRAINT "ForecastSnapshot_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ForecastSnapshotEntry" ADD CONSTRAINT "ForecastSnapshotEntry_snapshot_id_fkey" FOREIGN KEY ("snapshot_id") REFERENCES "ForecastSnapshot"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DealOutcomeEvent" ADD CONSTRAINT "DealOutcomeEvent_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DealOutcomeEvent" ADD CONSTRAINT "DealOutcomeEvent_actorUserId_fkey" FOREIGN KEY ("actorUserId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Historical inputs are append-only. Deletes remain available to an explicit retention process.
CREATE OR REPLACE FUNCTION prevent_analytics_history_update() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'Analytics history rows are immutable; append a new row instead.';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "DealOutcomeEvent_immutable_update" BEFORE UPDATE ON "DealOutcomeEvent"
  FOR EACH ROW EXECUTE FUNCTION prevent_analytics_history_update();
CREATE TRIGGER "LeadConversionEvent_immutable_update" BEFORE UPDATE ON "LeadConversionEvent"
  FOR EACH ROW EXECUTE FUNCTION prevent_analytics_history_update();
CREATE TRIGGER "DealExpectedCloseEvent_immutable_update" BEFORE UPDATE ON "DealExpectedCloseEvent"
  FOR EACH ROW EXECUTE FUNCTION prevent_analytics_history_update();
CREATE TRIGGER "ForecastSnapshot_immutable_update" BEFORE UPDATE ON "ForecastSnapshot"
  FOR EACH ROW EXECUTE FUNCTION prevent_analytics_history_update();
CREATE TRIGGER "ForecastSnapshotEntry_immutable_update" BEFORE UPDATE ON "ForecastSnapshotEntry"
  FOR EACH ROW EXECUTE FUNCTION prevent_analytics_history_update();
