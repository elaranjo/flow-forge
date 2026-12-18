CREATE TYPE "SalesIntegrationProvider" AS ENUM ('GMAIL', 'MICROSOFT_365', 'META_WHATSAPP', 'TWILIO_WHATSAPP');
CREATE TYPE "ProviderEnvironment" AS ENUM ('DEVELOPMENT', 'STAGING', 'PRODUCTION');

CREATE TABLE "provider_environment_readiness" (
    "id" TEXT NOT NULL,
    "provider" "SalesIntegrationProvider" NOT NULL,
    "environment" "ProviderEnvironment" NOT NULL,
    "accepted" BOOLEAN NOT NULL DEFAULT false,
    "acceptanceVersion" VARCHAR(80),
    "evidenceReference" VARCHAR(500),
    "authorizedScopes" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
    "configurationVerifiedAt" TIMESTAMP(3),
    "connectionVerifiedAt" TIMESTAMP(3),
    "acceptedByUserId" TEXT,
    "acceptedAt" TIMESTAMP(3),
    "blockedReason" VARCHAR(500),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "provider_environment_readiness_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "provider_readiness_audits" (
    "id" TEXT NOT NULL,
    "provider" "SalesIntegrationProvider" NOT NULL,
    "environment" "ProviderEnvironment" NOT NULL,
    "actorUserId" TEXT NOT NULL,
    "beforeState" JSONB,
    "afterState" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "provider_readiness_audits_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "tenant_provider_activations" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "provider" "SalesIntegrationProvider" NOT NULL,
    "syncEnabled" BOOLEAN NOT NULL DEFAULT false,
    "sendEnabled" BOOLEAN NOT NULL DEFAULT false,
    "sequencesEnabled" BOOLEAN NOT NULL DEFAULT false,
    "enabledByUserId" TEXT,
    "acceptanceVersion" VARCHAR(80),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "tenant_provider_activations_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "provider_activation_audits" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "activationId" TEXT,
    "actorUserId" TEXT NOT NULL,
    "provider" "SalesIntegrationProvider" NOT NULL,
    "environment" "ProviderEnvironment",
    "beforeState" JSONB,
    "afterState" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "provider_activation_audits_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "provider_environment_readiness_provider_environment_key" ON "provider_environment_readiness"("provider", "environment");
CREATE INDEX "provider_environment_readiness_environment_accepted_idx" ON "provider_environment_readiness"("environment", "accepted");
CREATE INDEX "provider_readiness_audits_provider_environment_createdAt_idx" ON "provider_readiness_audits"("provider", "environment", "createdAt");
CREATE INDEX "provider_readiness_audits_actorUserId_createdAt_idx" ON "provider_readiness_audits"("actorUserId", "createdAt");
CREATE UNIQUE INDEX "tenant_provider_activations_tenantId_provider_key" ON "tenant_provider_activations"("tenantId", "provider");
CREATE INDEX "tenant_provider_activations_provider_syncEnabled_sendEnabled_sequencesEnabled_idx" ON "tenant_provider_activations"("provider", "syncEnabled", "sendEnabled", "sequencesEnabled");
CREATE INDEX "provider_activation_audits_tenantId_provider_createdAt_idx" ON "provider_activation_audits"("tenantId", "provider", "createdAt");
CREATE INDEX "provider_activation_audits_actorUserId_createdAt_idx" ON "provider_activation_audits"("actorUserId", "createdAt");

ALTER TABLE "provider_readiness_audits"
ADD CONSTRAINT "provider_readiness_audits_provider_environment_fkey"
FOREIGN KEY ("provider", "environment") REFERENCES "provider_environment_readiness"("provider", "environment") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "tenant_provider_activations"
ADD CONSTRAINT "tenant_provider_activations_tenantId_fkey"
FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "provider_activation_audits"
ADD CONSTRAINT "provider_activation_audits_tenantId_fkey"
FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE,
ADD CONSTRAINT "provider_activation_audits_activationId_fkey"
FOREIGN KEY ("activationId") REFERENCES "tenant_provider_activations"("id") ON DELETE SET NULL ON UPDATE CASCADE;
