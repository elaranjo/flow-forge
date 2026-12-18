-- Add API to AgentToolType enum
ALTER TYPE "AgentToolType" ADD VALUE 'API';

-- Create OAuthProvider enum
CREATE TYPE "OAuthProvider" AS ENUM ('GOOGLE', 'MICROSOFT');

-- Create OAuthConnection table
CREATE TABLE "OAuthConnection" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "provider" "OAuthProvider" NOT NULL,
    "label" TEXT,
    "email" TEXT,
    "accessToken" TEXT NOT NULL,
    "refreshToken" TEXT,
    "expiresAt" TIMESTAMP(3),
    "scopes" TEXT[],
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "OAuthConnection_pkey" PRIMARY KEY ("id")
);

-- Create indexes
CREATE INDEX "OAuthConnection_tenantId_idx" ON "OAuthConnection"("tenantId");
CREATE INDEX "OAuthConnection_tenantId_provider_idx" ON "OAuthConnection"("tenantId", "provider");
CREATE UNIQUE INDEX "OAuthConnection_tenantId_provider_email_key" ON "OAuthConnection"("tenantId", "provider", "email");

-- Add foreign key
ALTER TABLE "OAuthConnection" ADD CONSTRAINT "OAuthConnection_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;
