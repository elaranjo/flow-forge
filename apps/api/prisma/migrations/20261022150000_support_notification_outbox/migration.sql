CREATE TABLE "support_notifications" (
    "id" TEXT NOT NULL,
    "case_id" TEXT NOT NULL,
    "message_id" TEXT NOT NULL,
    "recipient_email" VARCHAR(254) NOT NULL,
    "kind" VARCHAR(32) NOT NULL,
    "status" VARCHAR(24) NOT NULL DEFAULT 'PENDING',
    "idempotency_key" VARCHAR(180) NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "next_attempt_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lease_until" TIMESTAMP(3),
    "last_error_code" VARCHAR(80),
    "provider_message_id" VARCHAR(160),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "sent_at" TIMESTAMP(3),

    CONSTRAINT "support_notifications_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "support_notifications_idempotency_key_key" ON "support_notifications"("idempotency_key");
CREATE INDEX "support_notifications_status_next_attempt_at_idx" ON "support_notifications"("status", "next_attempt_at");
CREATE INDEX "support_notifications_case_id_created_at_idx" ON "support_notifications"("case_id", "created_at");

ALTER TABLE "support_notifications"
    ADD CONSTRAINT "support_notifications_case_id_fkey"
    FOREIGN KEY ("case_id") REFERENCES "customer_support_cases"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    ADD CONSTRAINT "support_notifications_message_id_fkey"
    FOREIGN KEY ("message_id") REFERENCES "customer_support_messages"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "support_notifications"
    ADD CONSTRAINT "support_notifications_attempts_check" CHECK ("attempts" >= 0);
