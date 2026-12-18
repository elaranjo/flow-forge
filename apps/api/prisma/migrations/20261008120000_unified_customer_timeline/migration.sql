CREATE TABLE "customer_timeline_entries" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "source_type" TEXT NOT NULL,
    "source_id" TEXT NOT NULL,
    "source_event_key" TEXT NOT NULL,
    "event_type" TEXT NOT NULL,
    "occurred_at" TIMESTAMP(3) NOT NULL,
    "actor_user_id" TEXT,
    "channel" TEXT,
    "contact_id" TEXT,
    "company_id" TEXT,
    "lead_id" TEXT,
    "deal_id" TEXT,
    "metadata" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "customer_timeline_entries_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "customer_timeline_entries_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "customer_timeline_entries_tenantId_source_event_key_key" ON "customer_timeline_entries"("tenantId", "source_event_key");
CREATE INDEX "customer_timeline_entries_tenantId_contact_id_occurred_at_id_idx" ON "customer_timeline_entries"("tenantId", "contact_id", "occurred_at" DESC, "id");
CREATE INDEX "customer_timeline_entries_tenantId_company_id_occurred_at_id_idx" ON "customer_timeline_entries"("tenantId", "company_id", "occurred_at" DESC, "id");
CREATE INDEX "customer_timeline_entries_tenantId_lead_id_occurred_at_id_idx" ON "customer_timeline_entries"("tenantId", "lead_id", "occurred_at" DESC, "id");
CREATE INDEX "customer_timeline_entries_tenantId_deal_id_occurred_at_id_idx" ON "customer_timeline_entries"("tenantId", "deal_id", "occurred_at" DESC, "id");
