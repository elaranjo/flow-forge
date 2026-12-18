-- Script para verificar agendamentos duplicados

-- 1. Verificar se há IDs duplicados (não deveria acontecer)
SELECT id, COUNT(*) as count
FROM "CalendarBooking"
GROUP BY id
HAVING COUNT(*) > 1;

-- 2. Verificar agendamentos com mesmo horário, recurso e cliente
SELECT 
  "tenantId",
  "resourceId",
  "customerName",
  "start",
  "end",
  COUNT(*) as count,
  array_agg(id) as booking_ids
FROM "CalendarBooking"
GROUP BY "tenantId", "resourceId", "customerName", "start", "end"
HAVING COUNT(*) > 1
ORDER BY count DESC;

-- 3. Verificar agendamentos com mesmo providerEventId
SELECT 
  "providerEventId",
  COUNT(*) as count,
  array_agg(id) as booking_ids,
  array_agg("customerName") as customers
FROM "CalendarBooking"
WHERE "providerEventId" IS NOT NULL
GROUP BY "providerEventId"
HAVING COUNT(*) > 1
ORDER BY count DESC;

-- 4. Ver detalhes dos agendamentos duplicados
SELECT 
  id,
  "customerName",
  "start",
  "end",
  status,
  "providerEventId",
  "syncStatus",
  "createdAt"
FROM "CalendarBooking"
WHERE "providerEventId" IN (
  SELECT "providerEventId"
  FROM "CalendarBooking"
  WHERE "providerEventId" IS NOT NULL
  GROUP BY "providerEventId"
  HAVING COUNT(*) > 1
)
ORDER BY "providerEventId", "createdAt";

-- 5. Contar total de agendamentos por tenant
SELECT 
  "tenantId",
  COUNT(*) as total_bookings,
  COUNT(DISTINCT "providerEventId") as unique_provider_events
FROM "CalendarBooking"
GROUP BY "tenantId";
