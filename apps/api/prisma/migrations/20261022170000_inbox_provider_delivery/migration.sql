ALTER TABLE "Message"
ADD COLUMN "providerIdempotencyKey" VARCHAR(128);

CREATE UNIQUE INDEX "Message_tenantId_providerIdempotencyKey_key"
ON "Message"("tenantId", "providerIdempotencyKey");

CREATE TABLE "provider_message_delivery_events" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "provider" "SalesIntegrationProvider" NOT NULL,
    "providerMessageId" VARCHAR(255) NOT NULL,
    "deliveryStatus" "EmailDeliveryStatus" NOT NULL,
    "providerStatus" VARCHAR(80) NOT NULL,
    "eventKey" VARCHAR(128) NOT NULL,
    "occurredAt" TIMESTAMP(3) NOT NULL,
    "payload" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "provider_message_delivery_events_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "provider_message_delivery_events_eventKey_key"
ON "provider_message_delivery_events"("eventKey");
CREATE INDEX "provider_message_delivery_events_lookup_idx"
ON "provider_message_delivery_events"("tenantId", "provider", "providerMessageId", "occurredAt");

ALTER TABLE "provider_message_delivery_events"
ADD CONSTRAINT "provider_message_delivery_events_tenantId_fkey"
FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;
