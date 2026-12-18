CREATE TYPE "PrivacyErasureStatus" AS ENUM ('AWAITING_APPROVAL', 'APPROVED', 'PROCESSING', 'PARTIAL', 'COMPLETED', 'REJECTED');
CREATE TYPE "PrivacyErasureSourceStatus" AS ENUM ('REVIEW_REQUIRED', 'RETENTION_HOLD', 'PENDING', 'PROCESSING', 'COMPLETED', 'FAILED', 'NOT_APPLICABLE');

CREATE TABLE "privacy_erasure_requests" (
  "id" TEXT NOT NULL,
  "protocol" VARCHAR(32) NOT NULL,
  "idempotency_key" VARCHAR(128) NOT NULL,
  "tenant_id" TEXT NOT NULL,
  "requester_user_id" TEXT NOT NULL,
  "subject_user_id" TEXT,
  "scope" "PrivacyRequestScope" NOT NULL,
  "status" "PrivacyErasureStatus" NOT NULL DEFAULT 'AWAITING_APPROVAL',
  "identity_method" VARCHAR(48) NOT NULL,
  "identity_verified_at" TIMESTAMP(3) NOT NULL,
  "impact_preview" JSONB NOT NULL,
  "retention_policy_version" VARCHAR(80),
  "approved_by_user_id" TEXT,
  "approved_at" TIMESTAMP(3),
  "rejected_at" TIMESTAMP(3),
  "rejection_reason" VARCHAR(500),
  "processing_started_at" TIMESTAMP(3),
  "completed_at" TIMESTAMP(3),
  "requested_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "privacy_erasure_requests_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "privacy_erasure_sources" (
  "id" TEXT NOT NULL,
  "request_id" TEXT NOT NULL,
  "source_key" VARCHAR(120) NOT NULL,
  "status" "PrivacyErasureSourceStatus" NOT NULL DEFAULT 'REVIEW_REQUIRED',
  "affected_count" INTEGER,
  "action" VARCHAR(32) NOT NULL,
  "reason_code" VARCHAR(80),
  "exception_owner" VARCHAR(160),
  "exception_due_at" TIMESTAMP(3),
  "evidence_reference" VARCHAR(255),
  "started_at" TIMESTAMP(3),
  "completed_at" TIMESTAMP(3),
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "privacy_erasure_sources_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "privacy_erasure_sources_request_id_fkey" FOREIGN KEY ("request_id") REFERENCES "privacy_erasure_requests"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "privacy_erasure_requests_protocol_key" ON "privacy_erasure_requests"("protocol");
CREATE UNIQUE INDEX "privacy_erasure_requests_tenant_id_requester_user_id_idempotency_key_key" ON "privacy_erasure_requests"("tenant_id", "requester_user_id", "idempotency_key");
CREATE INDEX "privacy_erasure_requests_tenant_id_requester_user_id_requested_at_idx" ON "privacy_erasure_requests"("tenant_id", "requester_user_id", "requested_at");
CREATE INDEX "privacy_erasure_requests_tenant_id_status_requested_at_idx" ON "privacy_erasure_requests"("tenant_id", "status", "requested_at");
CREATE UNIQUE INDEX "privacy_erasure_sources_request_id_source_key_key" ON "privacy_erasure_sources"("request_id", "source_key");
CREATE INDEX "privacy_erasure_sources_request_id_status_idx" ON "privacy_erasure_sources"("request_id", "status");
