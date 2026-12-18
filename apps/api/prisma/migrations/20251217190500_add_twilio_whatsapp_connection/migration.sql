-- CreateTable
CREATE TABLE "TwilioWhatsAppConnection" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "accountSid" TEXT NOT NULL,
    "authToken" TEXT NOT NULL,
    "fromNumber" TEXT NOT NULL,
    "webhookUrl" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TwilioWhatsAppConnection_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "TwilioWhatsAppConnection_tenantId_key" ON "TwilioWhatsAppConnection"("tenantId");

-- CreateIndex
CREATE INDEX "TwilioWhatsAppConnection_tenantId_idx" ON "TwilioWhatsAppConnection"("tenantId");

-- CreateIndex
CREATE INDEX "TwilioWhatsAppConnection_tenantId_active_idx" ON "TwilioWhatsAppConnection"("tenantId", "active");

-- AddForeignKey
ALTER TABLE "TwilioWhatsAppConnection" ADD CONSTRAINT "TwilioWhatsAppConnection_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;
