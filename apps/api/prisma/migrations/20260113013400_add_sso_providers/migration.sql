-- CreateEnum
CREATE TYPE "SSOProviderType" AS ENUM ('SAML', 'OAUTH2', 'OIDC', 'GOOGLE', 'AZURE_AD', 'OKTA');

-- CreateEnum
CREATE TYPE "ActorType" AS ENUM ('USER', 'SYSTEM', 'API_KEY', 'SSO');

-- CreateTable
CREATE TABLE "SSOProvider" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "provider" "SSOProviderType" NOT NULL,
    "name" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "entryPoint" TEXT,
    "issuer" TEXT,
    "cert" TEXT,
    "clientId" TEXT,
    "clientSecret" TEXT,
    "authorizationURL" TEXT,
    "tokenURL" TEXT,
    "jitEnabled" BOOLEAN NOT NULL DEFAULT false,
    "defaultRole" "UserRole" NOT NULL DEFAULT 'MEMBER',
    "roleMapping" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SSOProvider_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SSOSession" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "providerId" TEXT NOT NULL,
    "sessionId" TEXT NOT NULL,
    "nameId" TEXT,
    "attributes" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SSOSession_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "SSOProvider_tenantId_enabled_idx" ON "SSOProvider"("tenantId", "enabled");

-- CreateIndex
CREATE UNIQUE INDEX "SSOProvider_tenantId_provider_key" ON "SSOProvider"("tenantId", "provider");

-- CreateIndex
CREATE INDEX "SSOSession_userId_idx" ON "SSOSession"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "SSOSession_sessionId_key" ON "SSOSession"("sessionId");

-- AddForeignKey
ALTER TABLE "SSOProvider" ADD CONSTRAINT "SSOProvider_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SSOSession" ADD CONSTRAINT "SSOSession_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SSOSession" ADD CONSTRAINT "SSOSession_providerId_fkey" FOREIGN KEY ("providerId") REFERENCES "SSOProvider"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
