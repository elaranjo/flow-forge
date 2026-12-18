-- CreateEnum
CREATE TYPE "ModelType" AS ENUM ('GENERAL_PURPOSE', 'CONDENSED', 'CODE_SPECIALIST', 'VISION', 'REASONING');

-- CreateEnum
CREATE TYPE "ModelSize" AS ENUM ('XS', 'S', 'M', 'L', 'XL');

-- CreateEnum
CREATE TYPE "AgentVariableType" AS ENUM ('TEXT', 'TEXTAREA', 'FILE', 'API_URL', 'API_KEY', 'DB_CONNECTION', 'WEBHOOK_URL', 'SECRET');

-- CreateEnum
CREATE TYPE "AgentPublishStatus" AS ENUM ('PRIVATE', 'PENDING_REVIEW', 'PUBLISHED', 'REJECTED', 'FEATURED');

-- AlterTable
ALTER TABLE "Agent" ADD COLUMN     "modelSize" "ModelSize" NOT NULL DEFAULT 'M',
ADD COLUMN     "modelType" "ModelType" NOT NULL DEFAULT 'GENERAL_PURPOSE',
ADD COLUMN     "publishStatus" "AgentPublishStatus" NOT NULL DEFAULT 'PRIVATE',
ADD COLUMN     "publishedAt" TIMESTAMP(3),
ADD COLUMN     "templateId" TEXT;

-- CreateTable
CREATE TABLE "ModelMapping" (
    "id" TEXT NOT NULL,
    "modelType" "ModelType" NOT NULL,
    "modelSize" "ModelSize" NOT NULL,
    "provider" TEXT NOT NULL,
    "model" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "isDefault" BOOLEAN NOT NULL DEFAULT false,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ModelMapping_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProviderCredential" (
    "id" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "apiKey" TEXT NOT NULL,
    "baseUrl" TEXT,
    "isDefault" BOOLEAN NOT NULL DEFAULT false,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ProviderCredential_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AgentVariable" (
    "id" TEXT NOT NULL,
    "agentId" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "description" TEXT,
    "type" "AgentVariableType" NOT NULL,
    "required" BOOLEAN NOT NULL DEFAULT true,
    "placeholder" TEXT,
    "defaultValue" TEXT,
    "value" TEXT,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AgentVariable_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ModelMapping_modelType_modelSize_idx" ON "ModelMapping"("modelType", "modelSize");

-- CreateIndex
CREATE UNIQUE INDEX "ModelMapping_modelType_modelSize_provider_key" ON "ModelMapping"("modelType", "modelSize", "provider");

-- CreateIndex
CREATE UNIQUE INDEX "ProviderCredential_provider_key" ON "ProviderCredential"("provider");

-- CreateIndex
CREATE INDEX "AgentVariable_agentId_idx" ON "AgentVariable"("agentId");

-- CreateIndex
CREATE UNIQUE INDEX "AgentVariable_agentId_key_key" ON "AgentVariable"("agentId", "key");

-- CreateIndex
CREATE INDEX "Agent_tenantId_publishStatus_idx" ON "Agent"("tenantId", "publishStatus");

-- AddForeignKey
ALTER TABLE "AgentVariable" ADD CONSTRAINT "AgentVariable_agentId_fkey" FOREIGN KEY ("agentId") REFERENCES "Agent"("id") ON DELETE CASCADE ON UPDATE CASCADE;
