CREATE TABLE "billing_offers" (
    "id" TEXT NOT NULL,
    "code" VARCHAR(80) NOT NULL,
    "environment" VARCHAR(8) NOT NULL,
    "catalog_version" VARCHAR(80) NOT NULL,
    "plan" "TenantPlan" NOT NULL,
    "billing_interval" VARCHAR(10) NOT NULL,
    "currency" VARCHAR(3) NOT NULL,
    "currency_exponent" INTEGER NOT NULL,
    "unit_amount" INTEGER NOT NULL,
    "stripe_price_id" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT false,
    "approved_at" TIMESTAMP(3),
    "approval_reference" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "billing_offers_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "billing_offers_environment_check" CHECK ("environment" IN ('test', 'live')),
    CONSTRAINT "billing_offers_plan_check" CHECK ("plan" <> 'ESSENTIAL'),
    CONSTRAINT "billing_offers_interval_check" CHECK ("billing_interval" IN ('month', 'year')),
    CONSTRAINT "billing_offers_currency_check" CHECK ("currency" ~ '^[A-Z]{3}$'),
    CONSTRAINT "billing_offers_currency_exponent_check" CHECK ("currency_exponent" IN (0, 2, 3)),
    CONSTRAINT "billing_offers_amount_check" CHECK ("unit_amount" >= 0),
    CONSTRAINT "billing_offers_approval_check" CHECK (("approved_at" IS NULL) = ("approval_reference" IS NULL))
);

CREATE UNIQUE INDEX "billing_offers_environment_code_catalog_version_key"
    ON "billing_offers"("environment", "code", "catalog_version");
CREATE UNIQUE INDEX "billing_offers_environment_stripe_price_id_key"
    ON "billing_offers"("environment", "stripe_price_id");
CREATE INDEX "billing_offers_environment_catalog_version_enabled_idx"
    ON "billing_offers"("environment", "catalog_version", "enabled");
