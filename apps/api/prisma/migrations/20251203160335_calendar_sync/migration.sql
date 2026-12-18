/*
  Warnings:

  - Made the column `syncStatus` on table `CalendarBooking` required. This step will fail if there are existing NULL values in that column.

*/
-- AlterTable
ALTER TABLE "CalendarBooking" ALTER COLUMN "syncStatus" SET NOT NULL;

-- CreateIndex
CREATE INDEX "CalendarBooking_providerEventId_idx" ON "CalendarBooking"("providerEventId");

-- CreateIndex
CREATE INDEX "CalendarBooking_syncStatus_idx" ON "CalendarBooking"("syncStatus");
