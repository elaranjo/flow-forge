CREATE TABLE "AuthActionRateLimit" (
  "id" TEXT NOT NULL,
  "keyHash" TEXT NOT NULL,
  "windowStart" TIMESTAMP(3) NOT NULL,
  "attempts" INTEGER NOT NULL DEFAULT 1,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "AuthActionRateLimit_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "AuthActionRateLimit_keyHash_windowStart_key" ON "AuthActionRateLimit"("keyHash", "windowStart");
CREATE INDEX "AuthActionRateLimit_windowStart_idx" ON "AuthActionRateLimit"("windowStart");
