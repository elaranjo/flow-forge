# Trace Context Propagation

Este documento explica como o trace context é propagado entre serviços no FlowForge para rastreamento distribuído.

## Visão Geral

O FlowForge usa **OpenTelemetry** para propagação automática de trace context via HTTP headers. Isso permite rastrear requisições através de múltiplos serviços e criar traces distribuídos completos.

## Formatos Suportados

### 1. W3C Trace Context (Padrão)

Formato padrão recomendado pela W3C e OpenTelemetry.

**Headers:**
```http
traceparent: 00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01
tracestate: vendor1=value1,vendor2=value2
```

**Formato do traceparent:**
```
version-trace_id-parent_span_id-trace_flags
```

- **version**: `00` (versão atual)
- **trace_id**: 32 caracteres hex (16 bytes)
- **parent_span_id**: 16 caracteres hex (8 bytes)
- **trace_flags**: 2 caracteres hex (1 byte) - `01` = sampled, `00` = not sampled

### 2. B3 Multi-Header (Compatibilidade Zipkin)

Formato legado usado por sistemas Zipkin e alguns proxies.

**Headers:**
```http
X-B3-TraceId: 4bf92f3577b34da6a3ce929d0e0e4736
X-B3-SpanId: 00f067aa0ba902b7
X-B3-ParentSpanId: 00f067aa0ba902b6
X-B3-Sampled: 1
X-B3-Flags: 0
```

## Propagação Automática

A propagação é **automática** para:

### HTTP/HTTPS Requests

Todas as requisições HTTP (entrada e saída) propagam trace context automaticamente:

```typescript
// ✅ Automático - trace context propagado
await fetch('https://api.example.com/data');

// ✅ Automático - trace context propagado
import axios from 'axios';
await axios.get('https://api.example.com/data');

// ✅ Automático - trace context propagado
import { HttpService } from '@nestjs/axios';
await httpService.get('https://api.example.com/data');
```

### Express/NestJS Controllers

Controllers NestJS recebem e propagam trace context automaticamente:

```typescript
@Controller('users')
export class UsersController {
  @Get(':id')
  async getUser(@Param('id') id: string) {
    // Trace context já está disponível aqui
    const traceId = getTraceId();
    console.log('Trace ID:', traceId);

    return this.usersService.findOne(id);
  }
}
```

## Propagação Manual

Para casos onde a propagação automática não funciona (WebSockets, message queues, etc.):

### Injetando Trace Context

Use `injectTraceContext()` para adicionar headers em requisições manuais:

```typescript
import { injectTraceContext } from '../tracing/tracing-helpers';

async function callExternalAPI() {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'Authorization': 'Bearer token',
  };

  // Injeta trace context nos headers
  injectTraceContext(headers);

  const response = await fetch('https://api.example.com/data', {
    method: 'POST',
    headers,
    body: JSON.stringify({ data: 'value' }),
  });

  return response.json();
}
```

### Extraindo Trace Context

Use `extractTraceContext()` para extrair context de headers recebidos:

```typescript
import { extractTraceContext } from '../tracing/tracing-helpers';
import { context } from '@opentelemetry/api';

function handleWebSocketMessage(headers: Record<string, string>, message: any) {
  // Extrai trace context dos headers
  const ctx = extractTraceContext(headers);

  // Executa dentro do contexto extraído
  context.with(ctx, () => {
    // Agora spans criados aqui farão parte do trace original
    processMessage(message);
  });
}
```

## Correlação com Logs

Use trace ID e span ID para correlacionar logs com traces:

```typescript
import { getTraceId, getSpanId } from '../tracing/tracing-helpers';

function logWithTracing(message: string, data?: any) {
  const traceId = getTraceId();
  const spanId = getSpanId();

  logger.log(message, {
    ...data,
    traceId,
    spanId,
  });
}

// Uso
logWithTracing('Processing user request', { userId: '123' });
// Output: { message: 'Processing user request', userId: '123', traceId: '4bf92f...', spanId: '00f067...' }
```

## Sampling

Verifique se um span está sendo amostrado (recorded):

```typescript
import { isSpanSampled } from '../tracing/tracing-helpers';

function expensiveOperation() {
  // Só executa operações caras se o span está sendo amostrado
  if (isSpanSampled()) {
    collectDetailedMetrics();
  }

  // Lógica principal sempre executa
  processData();
}
```

## Message Queues (Redis, RabbitMQ, etc.)

Para propagar traces através de message queues:

### Publicando Mensagem

```typescript
import { injectTraceContext } from '../tracing/tracing-helpers';

async function publishMessage(queue: string, data: any) {
  const headers: Record<string, string> = {};

  // Injeta trace context
  injectTraceContext(headers);

  await messageQueue.publish(queue, {
    data,
    headers, // Inclui headers na mensagem
  });
}
```

### Consumindo Mensagem

```typescript
import { extractTraceContext } from '../tracing/tracing-helpers';
import { context } from '@opentelemetry/api';

async function consumeMessage(message: any) {
  // Extrai trace context dos headers
  const ctx = extractTraceContext(message.headers || {});

  // Processa dentro do contexto
  await context.with(ctx, async () => {
    await processMessage(message.data);
  });
}
```

## WebSockets

Para WebSockets, propague trace context no handshake inicial:

### Cliente WebSocket

```typescript
import { getTraceId, getSpanId } from '../tracing/tracing-helpers';

function connectWebSocket() {
  const traceId = getTraceId();
  const spanId = getSpanId();

  const ws = new WebSocket('ws://localhost:3000/socket', {
    headers: {
      'X-Trace-Id': traceId || '',
      'X-Span-Id': spanId || '',
    },
  });

  return ws;
}
```

### Servidor WebSocket

```typescript
import { extractTraceContext, withSpan } from '../tracing/tracing-helpers';

function handleWebSocketConnection(ws: WebSocket, request: IncomingMessage) {
  // Extrai trace context do handshake
  const ctx = extractTraceContext(request.headers);

  ws.on('message', (data) => {
    context.with(ctx, () => {
      withSpan('websocket.message', async () => {
        await handleMessage(data);
      });
    });
  });
}
```

## Temporal Workflows

Para propagar traces para Temporal workflows:

```typescript
import { injectTraceContext } from '../tracing/tracing-helpers';

async function startWorkflow(workflowId: string, args: any) {
  const headers: Record<string, string> = {};
  injectTraceContext(headers);

  await workflowClient.start({
    workflowId,
    args: {
      ...args,
      traceContext: headers, // Passa trace context como argumento
    },
  });
}

// No workflow
export async function myWorkflow(args: { traceContext?: Record<string, string> }) {
  if (args.traceContext) {
    const ctx = extractTraceContext(args.traceContext);

    return context.with(ctx, async () => {
      // Workflow executa dentro do trace context original
      return await doWork();
    });
  }

  return await doWork();
}
```

## Debugging

### Verificando Headers

Inspecione headers HTTP para ver trace context:

```bash
# Request com curl
curl -H "traceparent: 00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01" \
     https://api.example.com/endpoint

# Response headers
HTTP/1.1 200 OK
traceparent: 00-4bf92f3577b34da6a3ce929d0e0e4736-a1b2c3d4e5f6g7h8-01
```

### Logging Trace Context

```typescript
import { getTraceId, getSpanId, isSpanSampled } from '../tracing/tracing-helpers';

function debugTraceContext() {
  console.log('Trace ID:', getTraceId());
  console.log('Span ID:', getSpanId());
  console.log('Sampled:', isSpanSampled());
}
```

## Troubleshooting

### Trace não está conectado entre serviços

1. **Verificar se headers estão sendo propagados:**
   ```typescript
   const headers = {};
   injectTraceContext(headers);
   console.log('Headers:', headers);
   // Deve mostrar traceparent e X-B3-* headers
   ```

2. **Verificar se extração está funcionando:**
   ```typescript
   const ctx = extractTraceContext(incomingHeaders);
   console.log('Context:', ctx);
   ```

3. **Verificar instrumentação HTTP:**
   - Certifique-se de que `@opentelemetry/instrumentation-http` está habilitado
   - Verifique se a biblioteca HTTP está sendo instrumentada automaticamente

### Headers não aparecem

- **HTTP automático**: Instrumentação deve estar habilitada
- **HTTP manual**: Use `injectTraceContext()` explicitamente
- **Proxy/Load Balancer**: Configure para passar headers `traceparent` e `X-B3-*`

### Trace ID diferente em cada serviço

- Indica que trace context não está sendo propagado
- Verifique se headers estão sendo enviados/recebidos
- Certifique-se de que propagadores estão configurados corretamente

## Referências

- [W3C Trace Context Specification](https://www.w3.org/TR/trace-context/)
- [OpenTelemetry Context Propagation](https://opentelemetry.io/docs/instrumentation/js/propagation/)
- [B3 Propagation](https://github.com/openzipkin/b3-propagation)
