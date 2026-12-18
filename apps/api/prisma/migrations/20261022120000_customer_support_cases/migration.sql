CREATE TYPE "CustomerSupportCaseCategory" AS ENUM (
    'ACCESS',
    'BILLING',
    'BUG',
    'DATA_REQUEST',
    'INTEGRATION',
    'OTHER'
);

CREATE TYPE "CustomerSupportCaseStatus" AS ENUM (
    'OPEN',
    'IN_PROGRESS',
    'WAITING_CUSTOMER',
    'RESOLVED',
    'CLOSED'
);

CREATE TABLE "customer_support_cases" (
    "id" TEXT NOT NULL,
    "protocol" VARCHAR(32) NOT NULL,
    "tenant_id" TEXT,
    "requester_user_id" TEXT,
    "assignee_user_id" TEXT,
    "requester_name" VARCHAR(160) NOT NULL,
    "requester_email" VARCHAR(254) NOT NULL,
    "subject" VARCHAR(180) NOT NULL,
    "category" "CustomerSupportCaseCategory" NOT NULL,
    "status" "CustomerSupportCaseStatus" NOT NULL DEFAULT 'OPEN',
    "notification_status" VARCHAR(24) NOT NULL DEFAULT 'PENDING',
    "notification_attempts" INTEGER NOT NULL DEFAULT 0,
    "notification_next_attempt_at" TIMESTAMP(3),
    "last_notification_error_code" VARCHAR(80),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "resolved_at" TIMESTAMP(3),

    CONSTRAINT "customer_support_cases_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "customer_support_cases_notification_attempts_check" CHECK ("notification_attempts" >= 0)
);

CREATE TABLE "customer_support_messages" (
    "id" TEXT NOT NULL,
    "case_id" TEXT NOT NULL,
    "author_user_id" TEXT,
    "author_name" VARCHAR(160) NOT NULL,
    "body" TEXT NOT NULL,
    "internal_only" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "customer_support_messages_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "customer_support_cases_protocol_key" ON "customer_support_cases"("protocol");
CREATE INDEX "customer_support_cases_tenant_id_status_created_at_idx" ON "customer_support_cases"("tenant_id", "status", "created_at");
CREATE INDEX "customer_support_cases_requester_email_created_at_idx" ON "customer_support_cases"("requester_email", "created_at");
CREATE INDEX "customer_support_cases_notification_status_notification_next_attempt_at_idx" ON "customer_support_cases"("notification_status", "notification_next_attempt_at");
CREATE INDEX "customer_support_messages_case_id_created_at_idx" ON "customer_support_messages"("case_id", "created_at");

ALTER TABLE "customer_support_cases"
    ADD CONSTRAINT "customer_support_cases_tenant_id_fkey"
    FOREIGN KEY ("tenant_id") REFERENCES "Tenant"("id") ON DELETE SET NULL ON UPDATE CASCADE,
    ADD CONSTRAINT "customer_support_cases_requester_user_id_fkey"
    FOREIGN KEY ("requester_user_id") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE,
    ADD CONSTRAINT "customer_support_cases_assignee_user_id_fkey"
    FOREIGN KEY ("assignee_user_id") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "customer_support_messages"
    ADD CONSTRAINT "customer_support_messages_case_id_fkey"
    FOREIGN KEY ("case_id") REFERENCES "customer_support_cases"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    ADD CONSTRAINT "customer_support_messages_author_user_id_fkey"
    FOREIGN KEY ("author_user_id") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
