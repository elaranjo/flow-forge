CREATE TABLE "stripe_billing_events" (
    "id" TEXT NOT NULL,
    "event_id" TEXT NOT NULL,
    "event_type" TEXT NOT NULL,
    "livemode" BOOLEAN NOT NULL,
    "object_id" TEXT,
    "tenant_id" TEXT,
    "status" TEXT NOT NULL DEFAULT 'PROCESSING',
    "attempt_count" INTEGER NOT NULL DEFAULT 1,
    "lease_until" TIMESTAMP(3) NOT NULL,
    "last_error_code" TEXT,
    "received_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "processed_at" TIMESTAMP(3),

    CONSTRAINT "stripe_billing_events_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "stripe_billing_events_status_check" CHECK ("status" IN ('PROCESSING', 'PROCESSED', 'FAILED')),
    CONSTRAINT "stripe_billing_events_attempt_count_check" CHECK ("attempt_count" > 0)
);

CREATE UNIQUE INDEX "stripe_billing_events_event_id_key" ON "stripe_billing_events"("event_id");
CREATE INDEX "stripe_billing_events_tenant_id_received_at_idx" ON "stripe_billing_events"("tenant_id", "received_at");
CREATE INDEX "stripe_billing_events_status_lease_until_idx" ON "stripe_billing_events"("status", "lease_until");

ALTER TABLE "stripe_billing_events" ADD CONSTRAINT "stripe_billing_events_tenant_id_fkey"
    FOREIGN KEY ("tenant_id") REFERENCES "Tenant"("id") ON DELETE SET NULL ON UPDATE CASCADE;
