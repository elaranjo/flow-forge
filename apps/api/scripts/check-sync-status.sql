-- Script SQL para verificar status do Two-Way Sync
-- Execute no seu cliente PostgreSQL ou via Prisma Studio

-- ========================================
-- 1. INFORMAÇÕES DO TENANT
-- ========================================
SELECT 
  id,
  name,
  slug,
  language
FROM "Tenant"
WHERE id = 'cmi35x3230000xnepebk81iap';

-- ========================================
-- 2. CONEXÕES DO GOOGLE CALENDAR
-- ========================================
SELECT 
  id,
  provider,
  "createdAt",
  "expiresAt"
FROM "CalendarConnection"
WHERE "tenantId" = 'cmi35x3230000xnepebk81iap'
  AND provider = 'GOOGLE';

-- ========================================
-- 3. CANAIS DE SINCRONIZAÇÃO
-- ========================================
SELECT 
  "channelId",
  "resourceId",
  "calendarId",
  expiration,
  active,
  "syncToken",
  EXTRACT(EPOCH FROM (expiration - NOW())) / 3600 as hours_until_expiration,
  CASE 
    WHEN expiration < NOW() THEN '❌ EXPIRADO'
    WHEN EXTRACT(EPOCH FROM (expiration - NOW())) / 3600 < 24 THEN '⚠️ PRECISA RENOVAR'
    ELSE '✅ OK'
  END as status
FROM "CalendarSyncChannel"
WHERE "tenantId" = 'cmi35x3230000xnepebk81iap'
ORDER BY expiration ASC;

-- ========================================
-- 4. BOOKINGS SINCRONIZADOS
-- ========================================
SELECT 
  "customerName",
  start,
  "providerEventId",
  "syncStatus",
  "lastSyncedAt",
  CASE 
    WHEN "providerEventEtag" IS NOT NULL THEN '✅'
    ELSE '❌'
  END as has_etag,
  CASE 
    WHEN "contentHash" IS NOT NULL THEN '✅'
    ELSE '❌'
  END as has_hash
FROM "CalendarBooking"
WHERE "tenantId" = 'cmi35x3230000xnepebk81iap'
  AND "providerEventId" IS NOT NULL
ORDER BY "createdAt" DESC
LIMIT 10;

-- ========================================
-- 5. ESTATÍSTICAS DE SINCRONIZAÇÃO
-- ========================================
SELECT 
  "syncStatus",
  COUNT(*) as count,
  ROUND(COUNT(*) * 100.0 / SUM(COUNT(*)) OVER (), 2) as percentage
FROM "CalendarBooking"
WHERE "tenantId" = 'cmi35x3230000xnepebk81iap'
  AND "providerEventId" IS NOT NULL
GROUP BY "syncStatus";

-- ========================================
-- 6. CONFLITOS
-- ========================================
SELECT 
  cb."customerName",
  csc."conflictType",
  csc.resolution,
  csc."createdAt",
  csc."resolvedAt",
  CASE 
    WHEN csc."resolvedAt" IS NOT NULL THEN '✅ Resolvido'
    ELSE '⏳ Pendente'
  END as status
FROM "CalendarSyncConflict" csc
JOIN "CalendarBooking" cb ON cb.id = csc."bookingId"
WHERE csc."tenantId" = 'cmi35x3230000xnepebk81iap'
ORDER BY csc."createdAt" DESC
LIMIT 10;

-- ========================================
-- 7. CANAIS QUE PRECISAM RENOVAR
-- ========================================
SELECT 
  "channelId",
  expiration,
  EXTRACT(EPOCH FROM (expiration - NOW())) / 3600 as hours_until_expiration
FROM "CalendarSyncChannel"
WHERE "tenantId" = 'cmi35x3230000xnepebk81iap'
  AND active = true
  AND expiration < NOW() + INTERVAL '48 hours'
ORDER BY expiration ASC;
