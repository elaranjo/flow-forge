-- AlterTable
ALTER TABLE "Service" ADD COLUMN     "availableFrom" TIMESTAMP(3),
ADD COLUMN     "availableUntil" TIMESTAMP(3),
ADD COLUMN     "bufferMin" INTEGER NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "ServiceAvailabilityWindow" (
    "id" TEXT NOT NULL,
    "serviceId" TEXT NOT NULL,
    "dayOfWeek" INTEGER NOT NULL,
    "startMinutes" INTEGER NOT NULL,
    "endMinutes" INTEGER NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ServiceAvailabilityWindow_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ServiceAvailabilityWindow_serviceId_dayOfWeek_idx" ON "ServiceAvailabilityWindow"("serviceId", "dayOfWeek");

-- AddForeignKey
ALTER TABLE "ServiceAvailabilityWindow" ADD CONSTRAINT "ServiceAvailabilityWindow_serviceId_fkey" FOREIGN KEY ("serviceId") REFERENCES "Service"("id") ON DELETE CASCADE ON UPDATE CASCADE;
