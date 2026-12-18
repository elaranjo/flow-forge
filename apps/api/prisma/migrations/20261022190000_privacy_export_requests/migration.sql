CREATE TYPE "PrivacyRequestScope" AS ENUM ('SELF', 'TENANT');
CREATE TYPE "PrivacyRequestStatus" AS ENUM ('RECEIVED', 'VERIFYING', 'QUEUED', 'PROCESSING', 'PARTIAL', 'COMPLETED', 'FAILED');

CREATE TABLE "privacy_export_requests" (
    "id" TEXT NOT NULL,
    "protocol" VARCHAR(32) NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "requester_user_id" TEXT NOT NULL,
    "subject_user_id" TEXT,
    "scope" "PrivacyRequestScope" NOT NULL,
    "status" "PrivacyRequestStatus" NOT NULL DEFAULT 'RECEIVED',
    "identity_method" VARCHAR(48) NOT NULL,
    "identity_verified_at" TIMESTAMP(3) NOT NULL,
    "requested_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "privacy_export_requests_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "privacy_export_requests_protocol_key"
ON "privacy_export_requests"("protocol");
CREATE INDEX "privacy_export_requests_tenant_id_requester_user_id_request_idx"
ON "privacy_export_requests"("tenant_id", "requester_user_id", "requested_at");
CREATE INDEX "privacy_export_requests_tenant_id_status_requested_at_idx"
ON "privacy_export_requests"("tenant_id", "status", "requested_at");
