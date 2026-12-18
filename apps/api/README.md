# API Service

Backend NestJS responsável pela API CRM.

## Queue Health Endpoint

Para monitorar a saúde da fila de jobs, utilizamos o procedimento tRPC `jobs.health`, protegido pelo contexto CRM (requer `tenantId` válido).  
Ele retorna um snapshot com:

- `statusCounts`: contagem de jobs por status (`QUEUED`, `RUNNING`, `SUCCESS`, `FAILED`);
- `dlq.pending` e `dlq.total`: quantidade de entradas pendentes e totais no Dead Letter Queue;
- `averageQueueTimeMs`: média (em ms) do tempo entre `createdAt` e `startedAt` considerando os 100 jobs mais recentes com `startedAt` definido;
- `sampledJobs`: quantidade de jobs utilizados no cálculo da média.

### Exemplo de resposta

```json
{
  "statusCounts": {
    "QUEUED": 2,
    "RUNNING": 1,
    "SUCCESS": 45,
    "FAILED": 3
  },
  "dlq": {
    "pending": 1,
    "total": 4
  },
  "averageQueueTimeMs": 820,
  "sampledJobs": 36
}
```

Use esse snapshot em dashboards/alertas para identificar filas represadas (por exemplo, `QUEUED` alto ou `dlq.pending > 0`).

## Message Broker

O backend publica/consome eventos via `@flowforge/messaging`.  
Por padrão utilizamos o broker in-memory (bom para desenvolvimento), mas em produção configure:

```env
MESSAGE_BROKER=redis
REDIS_URL=redis://seu-servidor:6379
```

Com isso o `MessagingModule` instancia `RedisMessageBroker`, garantindo persistência, retries e escalabilidade entre múltiplas instâncias.

## Webhook do Telegram — secret_token (obrigatório)

Para autenticar os webhooks recebidos do Telegram, o `secret_token` é **obrigatório** (task 4.3):

- Ao chamar `setWebhook`, o `TelegramService` gera um token aleatório (`crypto.randomBytes(32).toString('hex')`) e o envia no campo `secret_token` do payload, persistindo-o na coluna `secretToken` da conexão.
- Em cada requisição de webhook, o Telegram devolve esse token no header `X-Telegram-Bot-Api-Secret-Token`.
- O `TelegramWebhookController` valida esse header com `crypto.timingSafeEqual` (comparação em tempo constante). Requisições sem header válido, ou de conexões sem `secretToken` configurado (ambiente legado), são **rejeitadas com `401 Unauthorized`** — nunca aceitas silenciosamente.
- Conectores legados que não possuírem `secretToken` precisam ser reativados (via `activateWebhook` ou `synchronizeActiveWebhooks`) para que o token seja gerado e persistido.
