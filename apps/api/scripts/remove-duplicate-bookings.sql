-- Script para remover agendamentos duplicados
-- Mantém apenas o registro mais antigo de cada grupo de duplicatas

-- 1. Ver duplicatas antes de deletar (para confirmar)
SELECT 
  "resourceId",
  "customerName",
  "start",
  "end",
  COUNT(*) as count,
  array_agg(id ORDER BY "createdAt") as booking_ids,
  array_agg("createdAt" ORDER BY "createdAt") as created_dates
FROM "CalendarBooking"
GROUP BY "resourceId", "customerName", "start", "end"
HAVING COUNT(*) > 1;

-- 2. Deletar duplicatas (mantém o mais antigo)
DELETE FROM "CalendarBooking"
WHERE id IN (
  SELECT id
  FROM (
    SELECT 
      id,
      ROW_NUMBER() OVER (
        PARTITION BY "resourceId", "customerName", "start", "end" 
        ORDER BY "createdAt" ASC
      ) as rn
    FROM "CalendarBooking"
  ) t
  WHERE rn > 1
);

-- 3. Verificar resultado
SELECT 
  "resourceId",
  "customerName",
  "start",
  "end",
  COUNT(*) as count
FROM "CalendarBooking"
GROUP BY "resourceId", "customerName", "start", "end"
HAVING COUNT(*) > 1;

-- Deve retornar 0 linhas se tudo foi removido corretamente
