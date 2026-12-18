# Structured Logging with Winston

Este documento explica como usar o logger estruturado Winston no FlowForge API.

## Visão Geral

O FlowForge usa **Winston** para structured logging com:
- ✅ JSON format para produção (machine-readable)
- ✅ Pretty-print para desenvolvimento (human-readable)
- ✅ Correlação automática com trace IDs
- ✅ Multiple transports (console, file, rotation)
- ✅ Log levels por ambiente
- ✅ Daily log rotation com compressão

## Quick Start

### Importação Básica

```typescript
import { logWithContext, logError, logHttpRequest } from '../logging/winston-logger';
```

### Logging Simples

```typescript
// Info log
logWithContext('info', 'User logged in', { userId: '123', email: 'user@example.com' });

// Warning
logWithContext('warn', 'API rate limit approaching', { requests: 950, limit: 1000 });

// Error
logWithContext('error', 'Failed to process payment', { orderId: 'ord_123' });

// Debug
logWithContext('debug', 'Cache miss', { key: 'user:123' });

// HTTP
logWithContext('http', 'External API call', { service: 'stripe', endpoint: '/charges' });
```

## Log Levels

Níveis disponíveis (ordem de prioridade):

| Level | Priority | Uso | Ambiente |
|-------|----------|-----|----------|
| `error` | 0 | Erros que requerem atenção | Todos |
| `warn` | 1 | Avisos importantes | Todos |
| `info` | 2 | Informações gerais | Prod, Staging, Dev |
| `http` | 3 | Requisições HTTP | Staging, Dev |
| `debug` | 4 | Debugging detalhado | Dev only |

### Configuração por Ambiente

```typescript
// Automático baseado em NODE_ENV
// production: 'info'
// staging: 'debug'
// development: 'debug'
// test: 'error'
```

## Logging de Erros

### Error Instances

```typescript
try {
  await dangerousOperation();
} catch (error) {
  logError('Operation failed', error, {
    operation: 'dangerousOperation',
    userId: '123',
  });
}
```

Output:
```json
{
  "level": "error",
  "message": "Operation failed",
  "timestamp": "2025-02-26T12:34:56.789Z",
  "error": {
    "name": "TypeError",
    "message": "Cannot read property 'foo' of undefined",
    "stack": "TypeError: Cannot read property...\n    at dangerousOperation..."
  },
  "operation": "dangerousOperation",
  "userId": "123",
  "traceId": "4bf92f3577b34da6a3ce929d0e0e4736",
  "spanId": "00f067aa0ba902b7"
}
```

### Custom Error Classes

```typescript
import { BaseError } from '../common/errors/base.error';

try {
  throw new LLMError('Rate limit exceeded', LLMErrorCode.RATE_LIMIT);
} catch (error) {
  logError('LLM call failed', error, {
    provider: 'openai',
    model: 'gpt-4',
  });
}
```

## HTTP Request Logging

### Manual Logging

```typescript
const startTime = Date.now();

// ... make request ...

const duration = Date.now() - startTime;

logHttpRequest('POST', '/api/users', 201, duration, {
  userId: user.id,
  tenantId: tenant.id,
});
```

### Automatic via Middleware

```typescript
// app.module.ts
import { HttpLoggerMiddleware } from './logging/http-logger.middleware';

export class AppModule {
  configure(consumer: MiddlewareConsumer) {
    consumer
      .apply(HttpLoggerMiddleware)
      .forRoutes('*');
  }
}
```

Logs automáticos para todas as requisições:
```json
{
  "level": "http",
  "message": "HTTP Request",
  "timestamp": "2025-02-26T12:34:56.789Z",
  "method": "POST",
  "url": "/api/users",
  "statusCode": 201,
  "duration": 45.5,
  "ip": "192.168.1.1",
  "userAgent": "Mozilla/5.0...",
  "traceId": "4bf92f3577b34da6a3ce929d0e0e4736"
}
```

## Trace Context Correlation

### Automático

O logger injeta automaticamente `traceId` e `spanId` em todos os logs:

```typescript
import { withSpan } from '../tracing/tracing-helpers';

await withSpan('operation.name', async () => {
  // Todos os logs aqui terão traceId e spanId automaticamente
  logWithContext('info', 'Processing started', { itemId: '123' });

  await processItem();

  logWithContext('info', 'Processing completed');
});
```

Output:
```json
{
  "level": "info",
  "message": "Processing started",
  "itemId": "123",
  "traceId": "4bf92f3577b34da6a3ce929d0e0e4736",
  "spanId": "00f067aa0ba902b7"
}
```

### Buscar Logs por Trace

Em produção, você pode correlacionar logs com traces:

```bash
# Grafana Loki query
{app="flowforge-api"} | json | traceId="4bf92f3577b34da6a3ce929d0e0e4736"

# AWS CloudWatch Insights
fields @timestamp, @message, traceId
| filter traceId = "4bf92f3577b34da6a3ce929d0e0e4736"
| sort @timestamp desc

# Elasticsearch
GET /logs-*/_search
{
  "query": {
    "term": { "traceId": "4bf92f3577b34da6a3ce929d0e0e4736" }
  }
}
```

## Child Loggers

Para adicionar contexto default a múltiplos logs:

```typescript
import { createChildLogger } from '../logging/winston-logger';

export class UserService {
  private readonly logger = createChildLogger({ service: 'UserService' });

  async createUser(data: CreateUserDto) {
    // Todos os logs terão { service: 'UserService' }
    this.logger.info('Creating user', { email: data.email });

    try {
      const user = await this.prisma.user.create({ data });
      this.logger.info('User created', { userId: user.id });
      return user;
    } catch (error) {
      this.logger.error('Failed to create user', { error });
      throw error;
    }
  }
}
```

## NestJS Integration

### Use como Logger Global

```typescript
// main.ts
import { WinstonLogger } from './logging/winston-logger';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, {
    logger: new WinstonLogger(),
  });

  await app.listen(3000);
}
```

### Use em Services/Controllers

```typescript
import { Injectable, Logger } from '@nestjs/common';

@Injectable()
export class MyService {
  private readonly logger = new Logger(MyService.name);

  async doSomething() {
    this.logger.log('Doing something');
    this.logger.error('Something went wrong', 'Stack trace');
    this.logger.warn('Warning message');
    this.logger.debug('Debug info');
  }
}
```

## Log Rotation

Logs são automaticamente rotacionados diariamente:

### Configuração

```typescript
// winston-logger.ts
const errorFileTransport = new DailyRotateFile({
  filename: 'logs/error-%DATE%.log',
  datePattern: 'YYYY-MM-DD',
  maxSize: '20m',      // Rotaciona quando arquivo > 20MB
  maxFiles: '14d',     // Mantém logs por 14 dias
  zippedArchive: true, // Comprime logs antigos
});
```

### Estrutura de Arquivos

```
logs/
├── combined-2025-02-26.log         # Todos os logs (hoje)
├── combined-2025-02-25.log.gz      # Logs de ontem (comprimido)
├── error-2025-02-26.log            # Apenas erros (hoje)
├── error-2025-02-25.log.gz
├── http-2025-02-26.log             # Apenas HTTP (hoje)
└── http-2025-02-25.log.gz
```

## Formatos de Output

### Development (Pretty-print)

```
2025-02-26 12:34:56 [info]: User logged in | traceId=4bf92f3577b34... | spanId=00f067aa... | {"userId":"123"}
2025-02-26 12:35:12 [error]: Operation failed | traceId=4bf92f3577b34... | {"operation":"payment"}
```

### Production (JSON)

```json
{
  "level": "info",
  "message": "User logged in",
  "timestamp": "2025-02-26T12:34:56.789Z",
  "userId": "123",
  "traceId": "4bf92f3577b34da6a3ce929d0e0e4736",
  "spanId": "00f067aa0ba902b7"
}
```

## Best Practices

### ✅ DO

```typescript
// Use structured context
logWithContext('info', 'User action', {
  userId: user.id,
  action: 'login',
  tenantId: tenant.id,
});

// Log significant events
logWithContext('info', 'Workflow executed', {
  workflowId: workflow.id,
  duration: executionTime,
  status: 'success',
});

// Log errors with full context
logError('Payment processing failed', error, {
  orderId: order.id,
  amount: order.total,
  provider: 'stripe',
});

// Use appropriate log levels
logWithContext('debug', 'Cache lookup', { key });  // Debug only
logWithContext('info', 'User signup', { userId }); // Important event
logWithContext('error', 'DB connection lost');     // Critical issue
```

### ❌ DON'T

```typescript
// Don't log sensitive data
logWithContext('info', 'User login', {
  password: user.password,     // ❌ Never log passwords
  apiKey: user.apiKey,         // ❌ Never log API keys
  creditCard: user.card,       // ❌ Never log payment info
});

// Don't use console.log
console.log('User logged in');  // ❌ Use logger instead

// Don't log in hot paths without level check
for (const item of millionItems) {
  logWithContext('debug', 'Processing item', { item }); // ❌ Too many logs
}

// Don't log giant objects
logWithContext('info', 'Request data', {
  data: hugeObject,  // ❌ Can fill disk
});
```

## Performance

### Log Sampling

Para hot paths, use sampling:

```typescript
let logCounter = 0;

function processItem(item: Item) {
  // Log apenas 1% dos items
  if (logCounter++ % 100 === 0) {
    logWithContext('debug', 'Processing item', {
      itemId: item.id,
      sampleRate: '1%',
    });
  }

  // Process item...
}
```

### Conditional Logging

```typescript
import { logger } from '../logging/winston-logger';

if (logger.isLevelEnabled('debug')) {
  const expensiveDebugInfo = computeExpensiveData();
  logWithContext('debug', 'Debug info', expensiveDebugInfo);
}
```

## External Log Aggregation

### Grafana Loki

```typescript
// Add Loki transport (production)
import LokiTransport from 'winston-loki';

logger.add(new LokiTransport({
  host: 'https://loki.example.com',
  labels: { app: 'flowforge-api' },
  json: true,
}));
```

### AWS CloudWatch

```typescript
import { WinstonCloudWatch } from 'winston-cloudwatch';

logger.add(new WinstonCloudWatch({
  logGroupName: '/aws/ecs/flowforge-api',
  logStreamName: `${instanceId}`,
  awsRegion: 'us-east-1',
}));
```

### Datadog

```typescript
import { datadog } from 'winston-datadog';

logger.add(datadog({
  apiKey: process.env.DATADOG_API_KEY,
  service: 'flowforge-api',
  env: process.env.NODE_ENV,
}));
```

## Troubleshooting

### Logs não aparecem

**1. Verificar log level:**
```typescript
console.log('Current log level:', logger.level);
```

**2. Verificar se arquivo existe:**
```bash
ls -la logs/
```

**3. Verificar permissões:**
```bash
chmod 755 logs/
```

### Logs não rotacionam

**1. Verificar configuração:**
```typescript
// Deve ter DailyRotateFile configurado
// Ver winston-logger.ts
```

**2. Verificar espaço em disco:**
```bash
df -h
```

### Trace ID não aparece

**1. Verificar se tracing está habilitado:**
```bash
# .env
OTEL_ENABLED=true
```

**2. Verificar se está dentro de um span:**
```typescript
import { withSpan } from '../tracing/tracing-helpers';

await withSpan('operation', async () => {
  // Logs aqui terão traceId
  logWithContext('info', 'Test');
});
```

## Referências

- [Winston Documentation](https://github.com/winstonjs/winston)
- [Daily Rotate File](https://github.com/winstonjs/winston-daily-rotate-file)
- [Log Levels](https://github.com/winstonjs/winston#logging-levels)
