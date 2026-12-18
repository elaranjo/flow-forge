-- Additive token transition: legacy raw-token columns remain until every issuer is migrated.
CREATE TYPE "EmailVerificationStatus" AS ENUM ('PENDING', 'SENT', 'FAILED', 'VERIFIED');

ALTER TABLE "User"
  ADD COLUMN "emailVerifyTokenHash" TEXT,
  ADD COLUMN "emailVerifyTokenExpiry" TIMESTAMP(3),
  ADD COLUMN "emailVerificationStatus" "EmailVerificationStatus" NOT NULL DEFAULT 'PENDING',
  ADD COLUMN "verificationEmailLastAttemptAt" TIMESTAMP(3),
  ADD COLUMN "verificationEmailSentAt" TIMESTAMP(3),
  ADD COLUMN "verificationEmailFailureCode" TEXT,
  ADD COLUMN "resetTokenHash" TEXT;

CREATE UNIQUE INDEX "User_emailVerifyTokenHash_key" ON "User"("emailVerifyTokenHash");
CREATE UNIQUE INDEX "User_resetTokenHash_key" ON "User"("resetTokenHash");

UPDATE "User" SET "emailVerificationStatus" = 'VERIFIED' WHERE "emailVerified" IS NOT NULL;
