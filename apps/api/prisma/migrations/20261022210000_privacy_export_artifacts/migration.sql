ALTER TABLE "privacy_export_requests"
ADD COLUMN "processing_lease_until" TIMESTAMP(3),
ADD COLUMN "processed_at" TIMESTAMP(3),
ADD COLUMN "artifact_ciphertext" TEXT,
ADD COLUMN "artifact_sha256" VARCHAR(64),
ADD COLUMN "artifact_size_bytes" INTEGER,
ADD COLUMN "artifact_mime_type" VARCHAR(80),
ADD COLUMN "artifact_expires_at" TIMESTAMP(3),
ADD COLUMN "artifact_manifest" JSONB,
ADD COLUMN "last_error_code" VARCHAR(80);

CREATE INDEX "privacy_export_requests_status_processing_lease_until_idx"
ON "privacy_export_requests"("status", "processing_lease_until");

CREATE INDEX "privacy_export_requests_artifact_expires_at_idx"
ON "privacy_export_requests"("artifact_expires_at");
