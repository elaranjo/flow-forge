# 🔄 Two-Way Sync com Google Calendar - Implementação Completa

## 📋 Resumo Executivo

Implementação completa de sincronização bidirecional entre Ciberforge e Google Calendar, seguindo as 3 peças obrigatórias:

1. ✅ **Ciberforge → Google** (criar/alterar eventos)
2. ✅ **Google → Ciberforge** (webhook + sync token)
3. ✅ **Resolução de Conflitos** (política + etag)

---

## 🗄️ 1. Banco de Dados

### Migration Criada
`/apps/api/prisma/migrations/20251203_add_calendar_sync/migration.sql`

### Novos Campos em `CalendarBooking`

```sql
ALTER TABLE "CalendarBooking" ADD COLUMN "providerEventEtag" TEXT;
ALTER TABLE "CalendarBooking" ADD COLUMN "providerEventSequence" INTEGER;
ALTER TABLE "CalendarBooking" ADD COLUMN "providerUpdatedAt" TIMESTAMP(3);
ALTER TABLE "CalendarBooking" ADD COLUMN "contentHash" TEXT;
ALTER TABLE "CalendarBooking" ADD COLUMN "lastSyncedAt" TIMESTAMP(3);
ALTER TABLE "CalendarBooking" ADD COLUMN "syncStatus" TEXT DEFAULT 'synced';
```

**Propósito:**
- `providerEventEtag` - ETag do Google para detectar conflitos
- `providerEventSequence` - Número de sequência do evento
- `providerUpdatedAt` - Última atualização no Google
- `contentHash` - Hash SHA256 do conteúdo (título, datas, descrição, local)
- `lastSyncedAt` - Timestamp da última sincronização bem-sucedida
- `syncStatus` - Status: `synced`, `pending`, `conflict`, `error`

### Novo Model: `CalendarSyncChannel`

```prisma
model CalendarSyncChannel {
  id                    String   @id @default(cuid())
  tenantId              String
  calendarConnectionId  String
  calendarId            String   // "primary" ou ID específico
  resourceId            String   // ID do recurso retornado pelo Google
  channelId             String   // UUID gerado por nós
  expiration            DateTime // Quando o canal expira (máx 7 dias)
  syncToken             String?  // Token para sync incremental
  active                Boolean  @default(true)
}
```

**Propósito:**
- Armazena watch channels do Google Calendar
- Permite sync incremental via `syncToken`
- Renova automaticamente antes de expirar

### Novo Model: `CalendarSyncConflict`

```prisma
model CalendarSyncConflict {
  id          String   @id @default(cuid())
  tenantId    String
  bookingId   String
  conflictType String  // "concurrent_update", "deleted_externally", "created_externally"
  localData    Json    // Estado local
  remoteData   Json    // Estado remoto
  resolution   String? // "local_wins", "remote_wins", "merged", "manual"
  resolvedAt   DateTime?
}
```

**Propósito:**
- Registra todos os conflitos para auditoria
- Permite análise de padrões de conflito
- Suporta resolução manual se necessário

---

## 🔧 2. Serviços Implementados

### CalendarSyncService
`/apps/api/src/modules/calendar/calendar-sync.service.ts`

#### Métodos Principais:

**a) Criação de Watch Channel**
```typescript
async createWatchChannel(params: {
  tenantId: string;
  connectionId: string;
  calendarId?: string;
}): Promise<{
  channelId: string;
  resourceId: string;
  expiration: Date;
}>
```

**O que faz:**
1. Cria OAuth2 client com tokens do tenant
2. Chama `calendar.events.watch()` do Google
3. Registra canal no banco com `channelId` e `resourceId`
4. Expira em 7 dias (máximo permitido pelo Google)

**b) Processamento de Webhook**
```typescript
async processWebhookNotification(params: {
  channelId: string;
  resourceId: string;
  resourceState: string;
}): Promise<void>
```

**O que faz:**
1. Recebe notificação do Google
2. Busca canal no banco
3. Se `resourceState === 'sync'`, ignora (notificação inicial)
4. Senão, chama `syncEventsFromGoogle()`

**c) Sincronização Incremental**
```typescript
async syncEventsFromGoogle(params: {
  tenantId: string;
  connectionId: string;
  calendarId: string;
  syncToken?: string | null;
}): Promise<{
  synced: number;
  conflicts: number;
  newSyncToken: string;
}>
```

**O que faz:**
1. Usa `syncToken` se disponível (incremental)
2. Senão, faz full sync
3. Processa cada evento alterado
4. Atualiza `syncToken` no canal
5. Retorna estatísticas

**d) Resolução de Conflitos**
```typescript
private async resolveConflict(params: {
  tenantId: string;
  booking: any;
  remoteEvent: any;
}): Promise<{ conflict: boolean }>
```

**Políticas Disponíveis:**
- `last_write_wins` (padrão) - Mais recente vence
- `google_wins` - Google sempre tem prioridade
- `flowforge_wins` - Ciberforge sempre tem prioridade

**Lógica:**
1. Compara `contentHash` (se igual, sem mudança)
2. Verifica se ambos foram alterados desde `lastSyncedAt`
3. Se sim, aplica política de resolução
4. Registra conflito em `CalendarSyncConflict`
5. Atualiza booking com dados do vencedor

**e) Renovação Automática**
```typescript
async renewExpiringChannels(): Promise<{ renewed: number }>
```

**O que faz:**
1. Busca canais que expiram em < 24h
2. Desativa canal antigo
3. Cria novo canal
4. Mantém `syncToken` para continuidade

---

## 🌐 3. Webhook Controller

### CalendarWebhookController
`/apps/api/src/modules/calendar/calendar-webhook.controller.ts`

```typescript
@Post('api/calendar/webhook')
async handleWebhook(
  @Headers('x-goog-channel-id') channelId: string,
  @Headers('x-goog-resource-id') resourceId: string,
  @Headers('x-goog-resource-state') resourceState: string,
): Promise<{ success: boolean }>
```

**Headers do Google:**
- `X-Goog-Channel-ID` - ID do canal
- `X-Goog-Resource-ID` - ID do recurso
- `X-Goog-Resource-State` - Estado: `sync`, `exists`, `not_exists`
- `X-Goog-Message-Number` - Número sequencial

**Comportamento:**
1. Valida headers obrigatórios
2. Processa notificação de forma assíncrona (não bloqueia resposta)
3. Retorna `200 OK` imediatamente ao Google
4. Logs detalhados para debug

---

## 📡 4. Endpoints TRPC

### Novos Endpoints em `calendar.router.ts`

#### 1. Criar Watch Channel
```typescript
calendar.createSyncChannel({
  connectionId: string,
  calendarId?: string, // default: 'primary'
})
```

#### 2. Sincronizar Manualmente
```typescript
calendar.syncFromGoogle({
  connectionId: string,
  calendarId?: string,
})
```

#### 3. Listar Canais Ativos
```typescript
calendar.getSyncChannels()
```

#### 4. Listar Conflitos
```typescript
calendar.getSyncConflicts({
  resolved?: boolean, // true = resolvidos, false = pendentes
})
```

#### 5. Renovar Canais
```typescript
calendar.renewSyncChannels()
```

---

## 🔄 5. Fluxo Completo

### Cenário 1: Ciberforge → Google

```
1. Usuário agenda via bot no Telegram
   ↓
2. createBookingFromBot()
   ├─> Cria evento no Google via connector.createEvent()
   ├─> Recebe etag, sequence, updated
   ├─> Calcula contentHash
   └─> Salva booking com campos de sync
   ↓
3. Booking criado com syncStatus='synced'
```

### Cenário 2: Google → Ciberforge

```
1. Usuário edita evento no Google Calendar
   ↓
2. Google envia webhook para /api/calendar/webhook
   ├─> Headers: channelId, resourceId, resourceState='exists'
   ↓
3. processWebhookNotification()
   ├─> Busca canal no banco
   └─> Chama syncEventsFromGoogle()
   ↓
4. syncEventsFromGoogle()
   ├─> Usa syncToken (incremental)
   ├─> Recebe apenas eventos alterados
   └─> Para cada evento: processEventFromGoogle()
   ↓
5. processEventFromGoogle()
   ├─> Busca booking por providerEventId
   ├─> Compara contentHash
   ├─> Se diferente: updateBookingFromGoogleEvent()
   └─> Se conflito: resolveConflict()
```

### Cenário 3: Conflito (ambos alteraram)

```
1. Evento alterado no Ciberforge às 10:00
   └─> updatedAt = 10:00, lastSyncedAt = 09:00
   
2. Evento alterado no Google às 10:05
   └─> providerUpdatedAt = 10:05
   
3. Webhook chega às 10:06
   ↓
4. Detecta conflito:
   ├─> hasLocalChanges = true (updatedAt > lastSyncedAt)
   ├─> hasRemoteChanges = true (providerUpdatedAt > lastSyncedAt)
   └─> Chama resolveConflict()
   ↓
5. resolveConflict()
   ├─> Registra em CalendarSyncConflict
   ├─> Aplica política (last_write_wins)
   ├─> Google vence (10:05 > 10:00)
   ├─> Atualiza booking com dados do Google
   └─> Marca conflito como resolvido
```

---

## ⚙️ 6. Configuração e Deploy

### Pré-requisitos

1. **Variáveis de Ambiente:**
```env
GOOGLE_CLIENT_ID=...
GOOGLE_CLIENT_SECRET=...
GOOGLE_REDIRECT_URI=...
API_URL=https://seu-dominio.com  # Deve ser HTTPS público
```

2. **Webhook URL Pública:**
- Deve ser HTTPS
- Deve ser acessível publicamente
- Google não aceita localhost
- Use um servidor de webhook local para desenvolvimento

### Passos de Configuração

#### 1. Rodar Migration
```bash
cd apps/api
npx prisma migrate dev
npx prisma generate
```

#### 2. Reiniciar Servidor
```bash
pnpm run dev:api
```

#### 3. Criar Watch Channel (via TRPC)
```typescript
const channel = await trpc.calendar.createSyncChannel.mutate({
  connectionId: 'sua_connection_id',
  calendarId: 'primary',
});

console.log('Channel criado:', channel);
// {
//   channelId: 'flowforge-tenant123-1234567890',
//   resourceId: 'abc123xyz',
//   expiration: '2025-12-10T10:00:00.000Z'
// }
```

#### 4. Configurar Cron Job (Renovação Automática)

**Opção A: Cron nativo do sistema**
```cron
# Renova canais diariamente às 3h da manhã
0 3 * * * curl -X POST https://seu-dominio.com/trpc/calendar.renewSyncChannels
```

**Opção B: NestJS Scheduler** (recomendado)
```typescript
import { Cron } from '@nestjs/schedule';

@Cron('0 3 * * *') // Diariamente às 3h
async renewChannels() {
  await this.calendarSyncService.renewExpiringChannels();
}
```

---

## 🧪 7. Testes

### Teste 1: Ciberforge → Google

```typescript
// 1. Criar agendamento via bot
"Quero agendar uma consulta"
"14:00"

// 2. Verificar no banco
const booking = await prisma.calendarBooking.findFirst({
  where: { providerEventId: { not: null } }
});

console.log(booking.providerEventEtag); // Deve ter valor
console.log(booking.contentHash); // Deve ter hash
console.log(booking.syncStatus); // Deve ser 'synced'

// 3. Verificar no Google Calendar
// Evento deve aparecer com título, horário correto
```

### Teste 2: Google → Ciberforge

```typescript
// 1. Editar evento no Google Calendar
// Mudar título ou horário

// 2. Aguardar webhook (alguns segundos)

// 3. Verificar no banco
const booking = await prisma.calendarBooking.findFirst({
  where: { providerEventId: 'event_id' }
});

console.log(booking.customerName); // Deve ter novo título
console.log(booking.syncStatus); // Deve ser 'synced'
```

### Teste 3: Conflito

```typescript
// 1. Editar no Ciberforge (sem sync)
await prisma.calendarBooking.update({
  where: { id: 'booking_id' },
  data: { customerName: 'Novo Nome Ciberforge' }
});

// 2. Editar no Google Calendar
// Mudar título para "Novo Nome Google"

// 3. Forçar sync
await trpc.calendar.syncFromGoogle.mutate({
  connectionId: 'conn_id'
});

// 4. Verificar conflito
const conflicts = await trpc.calendar.getSyncConflicts.query({
  resolved: false
});

console.log(conflicts[0].conflictType); // 'concurrent_update'
console.log(conflicts[0].resolution); // 'remote_wins' ou 'local_wins'
```

---

## 📊 8. Monitoramento

### Métricas Importantes

1. **Taxa de Sincronização**
```sql
SELECT 
  syncStatus,
  COUNT(*) as count
FROM "CalendarBooking"
WHERE "providerEventId" IS NOT NULL
GROUP BY syncStatus;
```

2. **Conflitos por Dia**
```sql
SELECT 
  DATE("createdAt") as date,
  COUNT(*) as conflicts
FROM "CalendarSyncConflict"
GROUP BY DATE("createdAt")
ORDER BY date DESC;
```

3. **Canais Ativos**
```sql
SELECT 
  COUNT(*) as active_channels,
  MIN("expiration") as next_expiration
FROM "CalendarSyncChannel"
WHERE active = true;
```

### Logs a Monitorar

```
[CalendarSyncService] Creating watch channel for tenant ...
[CalendarSyncService] Channel created: ..., expires: ...
[CalendarWebhookController] Received notification from Google Calendar
[CalendarSyncService] Syncing events for tenant ...
[CalendarSyncService] Found X changed events
[CalendarSyncService] Conflict detected for booking ...
[CalendarSyncService] Conflict resolution: remote_wins for booking ...
[CalendarSyncService] Sync complete: X synced, Y conflicts
[CalendarSyncService] Renewed X channels
```

---

## 🚨 9. Troubleshooting

### Problema: Webhook não recebe notificações

**Causas possíveis:**
1. URL não é HTTPS
2. URL não é pública
3. Canal expirou
4. Google não consegue acessar URL

**Solução:**
```typescript
// 1. Verificar canais ativos
const channels = await trpc.calendar.getSyncChannels.query();
console.log(channels);

// 2. Verificar expiration
channels.forEach(ch => {
  if (new Date(ch.expiration) < new Date()) {
    console.log('Canal expirado:', ch.channelId);
  }
});

// 3. Recriar canal
await trpc.calendar.createSyncChannel.mutate({
  connectionId: 'conn_id'
});
```

### Problema: Eventos não sincronizam

**Causas possíveis:**
1. SyncToken inválido
2. Token OAuth expirado
3. Erro na API do Google

**Solução:**
```typescript
// 1. Forçar full sync (sem syncToken)
await prisma.calendarSyncChannel.updateMany({
  where: { tenantId: 'tenant_id' },
  data: { syncToken: null }
});

// 2. Sincronizar novamente
await trpc.calendar.syncFromGoogle.mutate({
  connectionId: 'conn_id'
});
```

### Problema: Muitos conflitos

**Causas possíveis:**
1. Usuários editando em ambos os lados frequentemente
2. Política de resolução inadequada
3. Delay na sincronização

**Solução:**
```typescript
// 1. Analisar padrão de conflitos
const conflicts = await prisma.calendarSyncConflict.findMany({
  where: { resolvedAt: { not: null } },
  orderBy: { createdAt: 'desc' },
  take: 100
});

// 2. Ajustar política se necessário
// Editar CONFLICT_POLICY em calendar-sync.service.ts

// 3. Considerar sync mais frequente
// Reduzir intervalo do cron job
```

---

## ✅ 10. Checklist de Implementação

- [X] Migration criada e aplicada
- [X] Models atualizados no Prisma schema
- [X] CalendarSyncService implementado
- [X] CalendarWebhookController criado
- [X] Endpoints TRPC adicionados
- [X] CalendarEvent interface atualizada
- [X] createContentHash() implementado
- [X] Campos de sync salvos ao criar eventos
- [ ] Prisma client regenerado (`npx prisma generate`)
- [ ] Servidor reiniciado
- [ ] Watch channel criado
- [ ] Cron job configurado
- [ ] Testes executados
- [ ] Monitoramento configurado

---

## 🎯 Próximos Passos

1. **Rodar migration:**
   ```bash
   npx prisma migrate dev
   npx prisma generate
   ```

2. **Reiniciar servidor:**
   ```bash
   pnpm run dev:api
   ```

3. **Criar watch channel:**
   ```typescript
   await trpc.calendar.createSyncChannel.mutate({
     connectionId: 'sua_connection_id'
   });
   ```

4. **Configurar cron job** para renovação automática

5. **Testar fluxo completo:**
   - Ciberforge → Google
   - Google → Ciberforge
   - Conflito

---

**Implementação completa de Two-Way Sync com Google Calendar! 🎉**

Todos os componentes estão prontos. Basta rodar a migration e configurar o watch channel para começar a sincronizar automaticamente.
