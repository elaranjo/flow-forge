-- Existing accounts remain accessible until the audited legacy rollout enables this per user.
ALTER TABLE "User" ADD COLUMN "emailVerificationRequired" BOOLEAN NOT NULL DEFAULT false;
