-- CreateTable
CREATE TABLE "ServiceAvailabilityOverride" (
    "id" TEXT NOT NULL,
    "serviceId" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "isBlocked" BOOLEAN NOT NULL DEFAULT false,
    "timeSlots" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ServiceAvailabilityOverride_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ServiceAvailabilityOverride_serviceId_date_key" ON "ServiceAvailabilityOverride"("serviceId", "date");

-- CreateIndex
CREATE INDEX "ServiceAvailabilityOverride_serviceId_idx" ON "ServiceAvailabilityOverride"("serviceId");

-- AddForeignKey
ALTER TABLE "ServiceAvailabilityOverride" ADD CONSTRAINT "ServiceAvailabilityOverride_serviceId_fkey" FOREIGN KEY ("serviceId") REFERENCES "Service"("id") ON DELETE CASCADE ON UPDATE CASCADE;
