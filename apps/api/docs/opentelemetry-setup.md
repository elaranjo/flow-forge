# OpenTelemetry Distributed Tracing

Este documento descreve como configurar e usar o OpenTelemetry distributed tracing no FlowForge API.

## Visão Geral

O OpenTelemetry fornece observabilidade distribuída através de:
- **Traces**: Rastreamento de requisições através dos serviços
- **Automatic Instrumentation**: Instrumentação automática de HTTP, PostgreSQL, Redis, Express, etc.
- **OTLP Export**: Exportação de dados para Jaeger, Tempo, ou outros backends compatíveis

## Configuração

### Variáveis de Ambiente

```bash
# Habilitar tracing (padrão: false)
OTEL_ENABLED=true

# Nome do serviço (padrão: flowforge-api)
OTEL_SERVICE_NAME=flowforge-api

# Endpoint do coletor OTLP (padrão: http://localhost:4318/v1/traces)
OTEL_EXPORTER_OTLP_ENDPOINT=http://localhost:4318/v1/traces

# Versão do serviço (detectada automaticamente do package.json)
# npm_package_version=1.0.0
```

### Inicialização

O tracing é inicializado automaticamente no `main.ts` antes de qualquer outro código:

```typescript
import { initializeTracing } from './tracing';
initializeTracing();
```

**IMPORTANTE**: A inicialização deve acontecer o mais cedo possível para capturar todas as instrumentações automáticas.

## Backend de Tracing

### Opção 1: Jaeger (Desenvolvimento Local)

Jaeger é um sistema de tracing distribuído de código aberto ideal para desenvolvimento:

```bash
# Docker Compose (adicionar em infra/docker-compose.yml)
services:
  jaeger:
    image: jaegertracing/all-in-one:latest
    ports:
      - "4318:4318"   # OTLP HTTP receiver
      - "16686:16686" # Jaeger UI
    environment:
      - COLLECTOR_OTLP_ENABLED=true
```

Acessar UI: http://localhost:16686

### Opção 2: Grafana Tempo (Produção)

Tempo é um backend de tracing escalável para ambientes de produção:

```bash
# Configurar endpoint do Tempo
OTEL_EXPORTER_OTLP_ENDPOINT=https://tempo.example.com:4318/v1/traces

# Com autenticação (se necessário)
# Adicionar headers no código:
# headers: { 'Authorization': 'Bearer <token>' }
```

### Opção 3: Cloud Providers

#### Datadog

```bash
OTEL_EXPORTER_OTLP_ENDPOINT=https://http-intake.logs.datadoghq.com/v1/traces
# Configurar DD_API_KEY como header
```

#### New Relic

```bash
OTEL_EXPORTER_OTLP_ENDPOINT=https://otlp.nr-data.net:4318/v1/traces
# Configurar NEW_RELIC_LICENSE_KEY como header
```

## Instrumentações Automáticas

O OpenTelemetry instrumenta automaticamente:

### HTTP/HTTPS
- Todas as requisições HTTP/HTTPS (entrada e saída)
- Headers, status codes, latência
- **Ignorados**: `/health/live`, `/health/ready`, `/metrics`

### Express
- Rotas, middlewares, error handlers
- Nomes de rotas parametrizadas

### PostgreSQL (Prisma)
- Todas as queries SQL
- Query parameters (se `enhancedDatabaseReporting: true`)
- Connection pool metrics

### Redis
- Comandos Redis (GET, SET, etc.)
- Latência de operações

### File System
- **DESABILITADO** por padrão (muito verboso)

## Spans Customizados

Para criar spans customizados manualmente:

```typescript
import { trace } from '@opentelemetry/api';

const tracer = trace.getTracer('flowforge-api');

async function myFunction() {
  const span = tracer.startSpan('my-operation');

  try {
    // Adicionar atributos
    span.setAttribute('user.id', userId);
    span.setAttribute('operation.type', 'sync');

    // Seu código aqui
    const result = await doSomething();

    span.setStatus({ code: SpanStatusCode.OK });
    return result;
  } catch (error) {
    // Registrar erro
    span.recordException(error);
    span.setStatus({
      code: SpanStatusCode.ERROR,
      message: error.message,
    });
    throw error;
  } finally {
    span.end();
  }
}
```

## Trace Context Propagation

O trace context é propagado automaticamente via HTTP headers:
- `traceparent`: W3C Trace Context
- `tracestate`: Vendor-specific state

Exemplo de header:
```
traceparent: 00-4bf92f3577b34da6a3ce929d0e0e4736-00f067aa0ba902b7-01
```

## Shutdown Graceful

O SDK é automaticamente encerrado no recebimento de `SIGTERM`:

```typescript
// Já configurado automaticamente
process.on('SIGTERM', async () => {
  await shutdownTracing();
  // Flush pending spans
  // Close connections
});
```

## Performance

### Overhead

- **CPU**: ~1-2% de overhead em produção
- **Memória**: ~50-100MB adicional
- **Latência**: <1ms por span em média

### Sampling

Para ambientes de alta escala, configure sampling:

```typescript
// Em tracing.ts, adicionar:
import { TraceIdRatioBasedSampler } from '@opentelemetry/sdk-trace-base';

sdk = new NodeSDK({
  sampler: new TraceIdRatioBasedSampler(0.1), // 10% de traces
  // ... resto da config
});
```

## Troubleshooting

### Tracing não está funcionando

1. Verificar se `OTEL_ENABLED=true`
2. Verificar logs no startup:
   ```
   [OpenTelemetry] Initializing OpenTelemetry for flowforge-api@1.0.0
   [OpenTelemetry] OTLP endpoint: http://localhost:4318/v1/traces
   [OpenTelemetry] OpenTelemetry tracing initialized successfully
   ```

3. Verificar se o coletor está rodando:
   ```bash
   curl http://localhost:4318/v1/traces
   ```

### Spans não aparecem no Jaeger

1. Verificar se o endpoint está correto
2. Verificar network connectivity:
   ```bash
   docker logs jaeger
   ```

3. Verificar se há firewall bloqueando porta 4318

### Muito overhead

1. Reduzir sampling rate (ver seção Performance)
2. Desabilitar instrumentações desnecessárias:
   ```typescript
   '@opentelemetry/instrumentation-http': {
     enabled: false, // Desabilitar se não precisar
   }
   ```

## Integração com Logs

Correlacionar traces com logs usando trace ID:

```typescript
import { trace } from '@opentelemetry/api';

const span = trace.getActiveSpan();
if (span) {
  const traceId = span.spanContext().traceId;
  logger.log('Processing request', { traceId });
}
```

## Referências

- [OpenTelemetry Docs](https://opentelemetry.io/docs/)
- [Jaeger Docs](https://www.jaegertracing.io/docs/)
- [Grafana Tempo Docs](https://grafana.com/docs/tempo/)
- [OTLP Specification](https://opentelemetry.io/docs/specs/otlp/)
