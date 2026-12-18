-- Script para remover eventos pessoais sincronizados indevidamente
-- Esses eventos não têm Extended Properties do Ciberforge

-- 1. VISUALIZAR eventos que serão removidos (EXECUTE PRIMEIRO!)
SELECT 
  id,
  "customerName",
  "start",
  "end",
  status,
  "providerEventId",
  "serviceId",
  "createdAt"
FROM "CalendarBooking"
WHERE "tenantId" = 'SEU_TENANT_ID' -- ← SUBSTITUIR pelo seu tenant ID
  AND "providerEventId" IS NOT NULL
  AND "customerName" LIKE '%Niver Margô%'
ORDER BY "start" DESC;

-- 2. Ver estatísticas antes de deletar
SELECT 
  COUNT(*) as total_eventos_niver_margo,
  COUNT(DISTINCT "providerEventId") as eventos_unicos
FROM "CalendarBooking"
WHERE "tenantId" = 'SEU_TENANT_ID'
  AND "customerName" LIKE '%Niver Margô%';

-- 3. DELETAR eventos pessoais (CUIDADO!)
-- Descomente as linhas abaixo APENAS depois de verificar os resultados acima

/*
DELETE FROM "CalendarBooking"
WHERE "tenantId" = 'SEU_TENANT_ID'
  AND "customerName" LIKE '%Niver Margô%'
  AND "providerEventId" IS NOT NULL;
*/

-- 4. Verificar resultado
SELECT 
  COUNT(*) as eventos_restantes
FROM "CalendarBooking"
WHERE "tenantId" = 'SEU_TENANT_ID'
  AND "customerName" LIKE '%Niver Margô%';

-- ============================================
-- ALTERNATIVA: Remover TODOS eventos sem serviço
-- (mais agressivo, use com cuidado)
-- ============================================

-- 5. Ver eventos sem serviço associado
SELECT 
  id,
  "customerName",
  "start",
  "end",
  "providerEventId",
  "createdAt"
FROM "CalendarBooking"
WHERE "tenantId" = 'SEU_TENANT_ID'
  AND "serviceId" IS NULL
ORDER BY "start" DESC
LIMIT 50;

-- 6. Deletar eventos sem serviço (DESCOMENTE COM CUIDADO!)
/*
DELETE FROM "CalendarBooking"
WHERE "tenantId" = 'SEU_TENANT_ID'
  AND "serviceId" IS NULL
  AND "providerEventId" IS NOT NULL;
*/

-- ============================================
-- OPÇÃO MAIS SEGURA: Marcar como cancelados
-- (ao invés de deletar)
-- ============================================

-- 7. Marcar eventos pessoais como cancelados
/*
UPDATE "CalendarBooking"
SET 
  status = 'CANCELED',
  "updatedAt" = NOW()
WHERE "tenantId" = 'SEU_TENANT_ID'
  AND "customerName" LIKE '%Niver Margô%'
  AND status != 'CANCELED';
*/

-- 8. Verificar eventos cancelados
SELECT 
  COUNT(*) as eventos_cancelados
FROM "CalendarBooking"
WHERE "tenantId" = 'SEU_TENANT_ID'
  AND status = 'CANCELED';
