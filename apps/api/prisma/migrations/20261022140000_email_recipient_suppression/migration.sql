CREATE TYPE "EmailRecipientSuppressionReason" AS ENUM ('OPT_OUT');

CREATE TABLE "email_recipient_suppressions" (
  "id" TEXT NOT NULL,
  "tenant_id" TEXT NOT NULL,
  "normalized_email" VARCHAR(320) NOT NULL,
  "reason" "EmailRecipientSuppressionReason" NOT NULL DEFAULT 'OPT_OUT',
  "source_message_id" VARCHAR(255),
  "suppressed_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "email_recipient_suppressions_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "email_recipient_suppressions_tenant_id_normalized_email_key"
  ON "email_recipient_suppressions"("tenant_id", "normalized_email");
CREATE INDEX "email_recipient_suppressions_tenant_id_suppressed_at_idx"
  ON "email_recipient_suppressions"("tenant_id", "suppressed_at");
ALTER TABLE "email_recipient_suppressions"
  ADD CONSTRAINT "email_recipient_suppressions_tenant_id_fkey"
  FOREIGN KEY ("tenant_id") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;
