-- CreateTable
CREATE TABLE "TelegramConnection" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "botToken" TEXT NOT NULL,
    "webhookUrl" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TelegramConnection_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "TelegramConnection_tenantId_idx" ON "TelegramConnection"("tenantId");

-- CreateIndex
CREATE INDEX "TelegramConnection_tenantId_active_idx" ON "TelegramConnection"("tenantId", "active");

-- CreateIndex
CREATE UNIQUE INDEX "TelegramConnection_tenantId_key" ON "TelegramConnection"("tenantId");

-- AddForeignKey
ALTER TABLE "TelegramConnection" ADD CONSTRAINT "TelegramConnection_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;
