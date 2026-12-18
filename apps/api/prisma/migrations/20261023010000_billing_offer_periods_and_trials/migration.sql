ALTER TABLE "Tenant"
ADD COLUMN "subscription_offer_name" VARCHAR(80);

ALTER TABLE "billing_offers"
ADD COLUMN "display_name" VARCHAR(80) NOT NULL DEFAULT 'Unpublished',
ADD COLUMN "billing_interval_count" INTEGER NOT NULL DEFAULT 1,
ADD COLUMN "trial_period_days" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN "first_invoice_discount_amount" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN "stripe_coupon_id" TEXT;

ALTER TABLE "billing_offers"
DROP CONSTRAINT "billing_offers_interval_check",
ADD CONSTRAINT "billing_offers_display_name_check"
    CHECK (length(btrim("display_name")) > 0),
ADD CONSTRAINT "billing_offers_period_check"
    CHECK (
        ("billing_interval" = 'month' AND "billing_interval_count" IN (1, 6))
        OR ("billing_interval" = 'year' AND "billing_interval_count" = 1)
    ),
ADD CONSTRAINT "billing_offers_trial_days_check"
    CHECK ("trial_period_days" BETWEEN 0 AND 90),
ADD CONSTRAINT "billing_offers_first_invoice_discount_check"
    CHECK (
        "first_invoice_discount_amount" >= 0
        AND "first_invoice_discount_amount" < "unit_amount"
        AND (
            ("first_invoice_discount_amount" = 0 AND "stripe_coupon_id" IS NULL)
            OR (
                "first_invoice_discount_amount" > 0
                AND "stripe_coupon_id" IS NOT NULL
                AND "billing_interval" = 'month'
                AND "billing_interval_count" = 1
            )
        )
    );

CREATE UNIQUE INDEX "billing_offers_environment_stripe_coupon_id_key"
ON "billing_offers"("environment", "stripe_coupon_id")
WHERE "stripe_coupon_id" IS NOT NULL;
