# 🗓️ Configuração do Google Calendar

## ❌ Problema Atual

O agendamento está sendo salvo no **banco de dados**, mas **não está aparecendo no Google Calendar**.

### Causa

Não há uma **conexão ativa** com o Google Calendar configurada para o tenant.

## ✅ Solução: Conectar Google Calendar

### 1. Verificar Conexões Existentes

Use o endpoint TRPC para verificar se há conexões:

```typescript
// Via TRPC Client
const connections = await trpc.calendar.getConnections.query();
console.log('Conexões:', connections);
```

**Resposta esperada se NÃO houver conexão:**
```json
[]
```

**Resposta esperada se HOUVER conexão:**
```json
[
  {
    "id": "conn_123",
    "provider": "GOOGLE",
    "expiresAt": "2025-12-10T10:00:00.000Z",
    "createdAt": "2025-12-03T10:00:00.000Z",
    "updatedAt": "2025-12-03T10:00:00.000Z"
  }
]
```

### 2. Conectar Google Calendar

#### Opção A: Via Interface Web (Recomendado)

1. Acesse `/settings/integrations` ou `/settings/calendar`
2. Clique em "Conectar Google Calendar"
3. Autorize o acesso à sua conta Google
4. Aguarde a confirmação

#### Opção B: Via API Direta

**Passo 1: Criar URL de Autorização**

```typescript
const authUrl = await trpc.calendar.createAuthUrl.mutate({
  provider: 'GOOGLE',
  redirectUri: 'http://localhost:3000/api/calendar/callback'
});

console.log('Abra esta URL:', authUrl);
```

**Passo 2: Após Autorização**

O Google redirecionará para o `redirectUri` com um `code`. Use esse código para completar a conexão:

```typescript
await trpc.calendar.handleCallback.mutate({
  provider: 'GOOGLE',
  code: 'código_retornado_pelo_google',
  redirectUri: 'http://localhost:3000/api/calendar/callback'
});
```

### 3. Configurar Variáveis de Ambiente

Certifique-se de que as credenciais do Google estão configuradas no `.env`:

```env
# Google Calendar OAuth
GOOGLE_CLIENT_ID=seu_client_id_aqui
GOOGLE_CLIENT_SECRET=seu_client_secret_aqui
GOOGLE_REDIRECT_URI=http://localhost:3000/api/calendar/callback
```

#### Como Obter Credenciais do Google

1. Acesse [Google Cloud Console](https://console.cloud.google.com/)
2. Crie um novo projeto ou selecione um existente
3. Ative a **Google Calendar API**
4. Vá em **Credenciais** → **Criar Credenciais** → **ID do cliente OAuth 2.0**
5. Configure:
   - **Tipo de aplicativo**: Aplicativo da Web
   - **URIs de redirecionamento autorizados**: `http://localhost:3000/api/calendar/callback`
6. Copie o **Client ID** e **Client Secret**

### 4. Testar Conexão

Após conectar, teste criando um evento:

```typescript
const event = await trpc.calendar.createEvent.mutate({
  title: 'Teste de Integração',
  start: new Date('2025-12-03T14:00:00'),
  end: new Date('2025-12-03T15:00:00'),
  description: 'Evento de teste para verificar integração'
});

console.log('Evento criado:', event);
```

Verifique no Google Calendar se o evento apareceu.

## 🔍 Diagnóstico de Problemas

### Problema 1: "No active calendar connection found"

**Causa:** Nenhuma conexão configurada.

**Solução:** Siga os passos da seção 2 para conectar.

### Problema 2: "Access token expired"

**Causa:** Token de acesso expirou.

**Solução:** O sistema deve renovar automaticamente usando o refresh token. Se não funcionar:

```typescript
// Reconectar
await trpc.calendar.reconnect.mutate();
```

### Problema 3: Evento criado no DB mas não no Google Calendar

**Causa:** Erro silencioso na criação do evento externo.

**Solução:** Verifique os logs do servidor:

```bash
# Procure por:
[CalendarService] Creating event in external calendar
[CalendarService] Event created successfully
# ou
[CalendarService] Failed to create event in external calendar
```

Se houver erro, verifique:
- ✅ Conexão está ativa
- ✅ Token não expirou
- ✅ Credenciais do Google estão corretas
- ✅ Google Calendar API está habilitada no projeto

### Problema 4: "Invalid credentials"

**Causa:** Credenciais do Google incorretas ou expiradas.

**Solução:**
1. Verifique `GOOGLE_CLIENT_ID` e `GOOGLE_CLIENT_SECRET` no `.env`
2. Certifique-se de que o projeto no Google Cloud está ativo
3. Verifique se a Google Calendar API está habilitada
4. Reconecte a conta

## 📊 Fluxo Completo de Agendamento com Google Calendar

```
1. Usuário solicita agendamento via bot
   ↓
2. Bot consulta horários disponíveis
   ↓
3. Usuário seleciona horário
   ↓
4. Sistema tenta criar evento no Google Calendar
   ├─ ✅ Sucesso: Salva no DB com providerEventId
   └─ ❌ Falha: Salva no DB sem providerEventId (log de erro)
   ↓
5. Bot confirma agendamento
   ↓
6. Evento aparece no Google Calendar (se conexão OK)
```

## 🛠️ Comandos Úteis

### Verificar Status da Conexão

```typescript
const connections = await trpc.calendar.getConnections.query();
if (connections.length === 0) {
  console.log('❌ Nenhuma conexão configurada');
} else {
  console.log('✅ Conexões ativas:', connections);
}
```

### Listar Eventos do Google Calendar

```typescript
const events = await trpc.calendar.listEvents.query({
  from: new Date('2025-12-01'),
  to: new Date('2025-12-31')
});
console.log('Eventos:', events);
```

### Deletar Conexão (para reconectar)

```typescript
await trpc.calendar.deleteConnection.mutate({
  id: 'connection_id_aqui'
});
```

## 📝 Checklist de Configuração

- [X] Credenciais do Google configuradas no `.env`
- [X] Google Calendar API habilitada no Google Cloud
- [X] URI de redirecionamento configurada no Google Cloud
- [X] Conexão criada via interface ou API
- [X] Token de acesso válido (não expirado)
- [X] Teste de criação de evento bem-sucedido
- [X] Eventos aparecendo no Google Calendar

## 🎯 Próximos Passos

1. **Configure a conexão** seguindo a seção 2
2. **Teste criando um evento** manualmente
3. **Teste o agendamento via bot** novamente
4. **Verifique no Google Calendar** se o evento apareceu

---

**Nota:** Após configurar a conexão, todos os agendamentos futuros serão automaticamente sincronizados com o Google Calendar! 🎉
