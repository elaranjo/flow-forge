-- Add sync fields to CalendarBooking
ALTER TABLE "CalendarBooking" ADD COLUMN IF NOT EXISTS "providerEventEtag" TEXT;
ALTER TABLE "CalendarBooking" ADD COLUMN IF NOT EXISTS "providerEventSequence" INTEGER;
ALTER TABLE "CalendarBooking" ADD COLUMN IF NOT EXISTS "providerUpdatedAt" TIMESTAMP(3);
ALTER TABLE "CalendarBooking" ADD COLUMN IF NOT EXISTS "contentHash" TEXT;
ALTER TABLE "CalendarBooking" ADD COLUMN IF NOT EXISTS "lastSyncedAt" TIMESTAMP(3);
ALTER TABLE "CalendarBooking" ADD COLUMN IF NOT EXISTS "syncStatus" TEXT DEFAULT 'synced';

-- Create table for Google Calendar watch channels
CREATE TABLE IF NOT EXISTS "CalendarSyncChannel" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "tenantId" TEXT NOT NULL,
  "calendarConnectionId" TEXT NOT NULL,
  "calendarId" TEXT NOT NULL,
  "resourceId" TEXT NOT NULL,
  "channelId" TEXT NOT NULL,
  "expiration" TIMESTAMP(3) NOT NULL,
  "syncToken" TEXT,
  "active" BOOLEAN NOT NULL DEFAULT true,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  
  CONSTRAINT "CalendarSyncChannel_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "CalendarSyncChannel_calendarConnectionId_fkey" FOREIGN KEY ("calendarConnectionId") REFERENCES "CalendarConnection"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "CalendarSyncChannel_tenantId_idx" ON "CalendarSyncChannel"("tenantId");
CREATE INDEX IF NOT EXISTS "CalendarSyncChannel_channelId_idx" ON "CalendarSyncChannel"("channelId");
CREATE INDEX IF NOT EXISTS "CalendarSyncChannel_expiration_idx" ON "CalendarSyncChannel"("expiration");
CREATE UNIQUE INDEX IF NOT EXISTS "CalendarSyncChannel_calendarConnectionId_calendarId_key" ON "CalendarSyncChannel"("calendarConnectionId", "calendarId");

-- Create table for sync conflict resolution
CREATE TABLE IF NOT EXISTS "CalendarSyncConflict" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "tenantId" TEXT NOT NULL,
  "bookingId" TEXT NOT NULL,
  "conflictType" TEXT NOT NULL,
  "localData" JSONB NOT NULL,
  "remoteData" JSONB NOT NULL,
  "resolution" TEXT,
  "resolvedAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  
  CONSTRAINT "CalendarSyncConflict_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "CalendarSyncConflict_bookingId_fkey" FOREIGN KEY ("bookingId") REFERENCES "CalendarBooking"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "CalendarSyncConflict_tenantId_idx" ON "CalendarSyncConflict"("tenantId");
CREATE INDEX IF NOT EXISTS "CalendarSyncConflict_bookingId_idx" ON "CalendarSyncConflict"("bookingId");
CREATE INDEX IF NOT EXISTS "CalendarSyncConflict_createdAt_idx" ON "CalendarSyncConflict"("createdAt");
