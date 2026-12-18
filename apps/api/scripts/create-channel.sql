-- Script SQL para criar watch channel manualmente
-- IMPORTANTE: Execute este script APENAS se o método automático falhar
-- Normalmente você deve usar o endpoint TRPC ou o serviço

-- Primeiro, vamos verificar a conexão
SELECT 
  id,
  "tenantId",
  provider,
  "createdAt"
FROM "CalendarConnection"
WHERE id = 'cmimfpkvj0001xnvlyumpjnao';

-- ⚠️ ATENÇÃO: Este script cria apenas o registro no banco
-- Você AINDA PRECISA criar o watch channel no Google Calendar API
-- Use o comando curl abaixo DEPOIS de ter um token de autenticação válido

/*
Para criar o watch channel corretamente, você precisa:

1. Obter um token de acesso válido da conexão
2. Fazer uma chamada para a API do Google Calendar:

curl -X POST https://www.googleapis.com/calendar/v3/calendars/primary/events/watch \
  -H "Authorization: Bearer SEU_ACCESS_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "id": "flowforge-cmi35x3230000xnepebk81iap-TIMESTAMP",
    "type": "web_hook",
    "address": "https://a3de812c9707.ngrok-free.app/api/calendar/webhook"
  }'

3. Com o resourceId retornado, inserir no banco:

INSERT INTO "CalendarSyncChannel" (
  id,
  "tenantId",
  "connectionId",
  "channelId",
  "resourceId",
  "calendarId",
  expiration,
  active,
  "createdAt",
  "updatedAt"
) VALUES (
  gen_random_uuid(),
  'cmi35x3230000xnepebk81iap',
  'cmimfpkvj0001xnvlyumpjnao',
  'flowforge-cmi35x3230000xnepebk81iap-TIMESTAMP',
  'RESOURCE_ID_DO_GOOGLE',
  'primary',
  NOW() + INTERVAL '7 days',
  true,
  NOW(),
  NOW()
);
*/

-- Verificar se o canal foi criado
SELECT 
  "channelId",
  "resourceId",
  expiration,
  active,
  EXTRACT(EPOCH FROM (expiration - NOW())) / 3600 as hours_until_expiration
FROM "CalendarSyncChannel"
WHERE "tenantId" = 'cmi35x3230000xnepebk81iap';
