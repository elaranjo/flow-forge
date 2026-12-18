CREATE TABLE "billing_checkout_attempts" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "stripe_price_id" TEXT NOT NULL,
    "stripe_session_id" TEXT,
    "checkout_url" TEXT,
    "status" TEXT NOT NULL DEFAULT 'CREATING',
    "lease_until" TIMESTAMP(3) NOT NULL,
    "expires_at" TIMESTAMP(3),
    "last_error_code" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "billing_checkout_attempts_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "billing_checkout_attempts_status_check" CHECK ("status" IN ('CREATING', 'OPEN', 'COMPLETED', 'EXPIRED'))
);

CREATE UNIQUE INDEX "billing_checkout_attempts_stripe_session_id_key" ON "billing_checkout_attempts"("stripe_session_id");
CREATE INDEX "billing_checkout_attempts_tenant_id_created_at_idx" ON "billing_checkout_attempts"("tenant_id", "created_at");
CREATE UNIQUE INDEX "billing_checkout_attempts_one_active_per_tenant_key"
    ON "billing_checkout_attempts"("tenant_id") WHERE "status" IN ('CREATING', 'OPEN');

ALTER TABLE "billing_checkout_attempts" ADD CONSTRAINT "billing_checkout_attempts_tenant_id_fkey"
    FOREIGN KEY ("tenant_id") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;
