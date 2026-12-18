ALTER TABLE "AuditLogRetentionPolicy"
ADD COLUMN "policy_version" VARCHAR(80),
ADD COLUMN "approval_reference" VARCHAR(255),
ADD COLUMN "approved_by" VARCHAR(255),
ADD COLUMN "approved_at" TIMESTAMPTZ(6);

-- Existing auto-delete policies used implicit defaults and have no approval evidence.
-- Preserve their rows, but disable deletion until each policy is reviewed and approved.
UPDATE "AuditLogRetentionPolicy"
SET "autoDeleteEnabled" = FALSE;

ALTER TABLE "AuditLogRetentionPolicy"
ALTER COLUMN "autoDeleteEnabled" SET DEFAULT FALSE;

CREATE FUNCTION enforce_audit_log_retention_approval()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW."autoDeleteEnabled" IS TRUE AND (
    NEW."policy_version" IS NULL OR
    BTRIM(NEW."policy_version") = '' OR
    NEW."approval_reference" IS NULL OR
    BTRIM(NEW."approval_reference") = '' OR
    NEW."approved_by" IS NULL OR
    BTRIM(NEW."approved_by") = '' OR
    NEW."approved_at" IS NULL
  ) THEN
    NEW."autoDeleteEnabled" := FALSE;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER audit_log_retention_requires_approval
BEFORE INSERT OR UPDATE ON "AuditLogRetentionPolicy"
FOR EACH ROW EXECUTE FUNCTION enforce_audit_log_retention_approval();
