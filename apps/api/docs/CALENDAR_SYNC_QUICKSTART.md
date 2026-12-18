# 🚀 Google Calendar Two-Way Sync - Guia Rápido

## ✅ Pré-requisitos

- [X] Migration aplicada (`20251203_add_calendar_sync`)
- [X] Prisma client regenerado
- [X] Servidor API rodando
- [X] Conexão com Google Calendar configurada

## 📋 Setup em 5 Passos

### 1. Configurar URL Pública (Desenvolvimento)

```bash
# Instalar ngrok (se ainda não tiver)
brew install ngrok

# Expor porta da API (ajuste se necessário)
ngrok http 3001

# Copiar URL HTTPS gerada
# Exemplo: https://a3de812c9707.ngrok-free.app
```

**Atualizar `.env`:**
```env
API_URL=https://sua-url-ngrok.ngrok-free.app
```

**Reiniciar servidor:**
```bash
pnpm run dev:api
```

### 2. Criar Watch Channel

Via TRPC no frontend ou Postman:

```typescript
const channel = await trpc.calendar.createSyncChannel.mutate({
  connectionId: 'clxxxxx', // ID da sua conexão do Google Calendar
  calendarId: 'primary'     // ou ID específico do calendário
});

console.log('✅ Canal criado:', channel);
// {
//   channelId: 'flowforge-tenant123-1234567890',
//   resourceId: 'abc123xyz',
//   expiration: '2025-12-10T13:08:00.000Z'
// }
```

**Verificar no banco:**
```sql
SELECT * FROM "CalendarSyncChannel" WHERE active = true;
```

### 3. Testar Ciberforge → Google

```bash
# 1. Criar agendamento via bot
"Quero agendar uma consulta"
"14:00"

# 2. Verificar no Google Calendar
# ✅ Evento deve aparecer

# 3. Verificar no banco
SELECT 
  customerName,
  providerEventId,
  providerEventEtag,
  syncStatus
FROM "CalendarBooking"
WHERE "providerEventId" IS NOT NULL
ORDER BY "createdAt" DESC
LIMIT 5;
```

### 4. Testar Google → Ciberforge

```bash
# 1. Editar evento no Google Calendar
# Mudar título ou horário

# 2. Aguardar webhook (5-10 segundos)

# 3. Verificar logs do servidor
# Deve aparecer: "[CalendarSyncService] Syncing events..."

# 4. Verificar no banco
SELECT 
  customerName,
  syncStatus,
  lastSyncedAt
FROM "CalendarBooking"
WHERE "providerEventId" = 'event_id_aqui';
```

### 5. Verificar Scheduler

O scheduler está configurado para:

- **Renovação de canais**: Diariamente às 3h da manhã
- **Limpeza de conflitos**: Semanalmente aos domingos

**Verificar logs:**
```bash
# Procurar por:
[CalendarSyncScheduler] Starting automatic channel renewal...
[CalendarSyncScheduler] Channel renewal completed: X channels renewed
```

**Forçar renovação manual (para testar):**
```typescript
await trpc.calendar.renewSyncChannels.mutate();
```

## 🧪 Testes de Conflito

### Cenário: Edição Simultânea

```bash
# 1. Editar no Ciberforge (direto no banco)
UPDATE "CalendarBooking"
SET "customerName" = 'Nome Ciberforge'
WHERE id = 'booking_id';

# 2. Editar no Google Calendar
# Mudar título para "Nome Google"

# 3. Forçar sincronização
await trpc.calendar.syncFromGoogle.mutate({
  connectionId: 'conn_id'
});

# 4. Verificar conflito
SELECT 
  conflictType,
  resolution,
  localData,
  remoteData
FROM "CalendarSyncConflict"
WHERE "bookingId" = 'booking_id';
```

## 📊 Queries Úteis

### Status de Sincronização

```sql
SELECT 
  syncStatus,
  COUNT(*) as count,
  ROUND(COUNT(*) * 100.0 / SUM(COUNT(*)) OVER (), 2) as percentage
FROM "CalendarBooking"
WHERE "providerEventId" IS NOT NULL
GROUP BY syncStatus;
```

### Conflitos Recentes

```sql
SELECT 
  cb.customerName,
  csc.conflictType,
  csc.resolution,
  csc.createdAt
FROM "CalendarSyncConflict" csc
JOIN "CalendarBooking" cb ON cb.id = csc."bookingId"
WHERE csc."createdAt" > NOW() - INTERVAL '7 days'
ORDER BY csc."createdAt" DESC;
```

### Canais Próximos de Expirar

```sql
SELECT 
  channelId,
  expiration,
  EXTRACT(EPOCH FROM (expiration - NOW())) / 3600 as hours_until_expiration
FROM "CalendarSyncChannel"
WHERE active = true
  AND expiration < NOW() + INTERVAL '48 hours'
ORDER BY expiration ASC;
```

## 🔧 Troubleshooting

### Webhook não recebe notificações

**Problema:** Google não consegue acessar o webhook

**Soluções:**
1. Verificar se ngrok está rodando
2. Verificar se `API_URL` está correto no `.env`
3. Verificar se canal não expirou:
   ```sql
   SELECT * FROM "CalendarSyncChannel" 
   WHERE expiration < NOW();
   ```
4. Recriar canal se necessário

### Eventos não sincronizam

**Problema:** SyncToken inválido ou OAuth expirado

**Soluções:**
1. Forçar full sync (sem syncToken):
   ```sql
   UPDATE "CalendarSyncChannel"
   SET "syncToken" = NULL
   WHERE "tenantId" = 'tenant_id';
   ```
2. Sincronizar novamente via TRPC
3. Verificar se tokens OAuth estão válidos

### Muitos conflitos

**Problema:** Usuários editando em ambos os lados

**Soluções:**
1. Analisar padrão de conflitos
2. Ajustar política de resolução em `calendar-sync.service.ts`:
   ```typescript
   private readonly CONFLICT_POLICY = 'google_wins'; // ou 'flowforge_wins'
   ```
3. Considerar sync mais frequente (reduzir intervalo do cron)

## 📝 Endpoints TRPC Disponíveis

```typescript
// Criar canal de sincronização
calendar.createSyncChannel({ connectionId, calendarId? })

// Sincronizar manualmente
calendar.syncFromGoogle({ connectionId, calendarId? })

// Listar canais ativos
calendar.getSyncChannels()

// Listar conflitos
calendar.getSyncConflicts({ resolved?: boolean })

// Renovar canais
calendar.renewSyncChannels()
```

## 🎯 Checklist de Validação

- [ ] Ngrok rodando e URL configurada
- [ ] Watch channel criado
- [ ] Evento criado no Ciberforge aparece no Google
- [ ] Evento editado no Google atualiza no Ciberforge
- [ ] Conflitos são detectados e resolvidos
- [ ] Scheduler está rodando (verificar logs)
- [ ] Queries de monitoramento funcionando

## 📚 Documentação Completa

Para detalhes técnicos completos, consulte:
- `/apps/api/docs/TWO_WAY_SYNC_IMPLEMENTATION.md`
- `/apps/api/docs/GOOGLE_CALENDAR_SETUP.md`

---

**✅ Setup completo! O two-way sync está funcionando.**
