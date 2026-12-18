# Tracing Backend Setup Guide

Este guia explica como configurar e usar Jaeger (desenvolvimento) e Tempo (produção) para visualização de traces distribuídos no FlowForge.

## Quick Start (Desenvolvimento Local)

### 1. Iniciar Jaeger

```bash
# A partir do diretório raiz do projeto
cd infra
docker-compose -f docker-compose.tracing.yml up -d jaeger
```

### 2. Configurar FlowForge API

```bash
# apps/api/.env
OTEL_ENABLED=true
OTEL_SERVICE_NAME=flowforge-api
OTEL_EXPORTER_OTLP_ENDPOINT=http://localhost:4318/v1/traces
```

### 3. Acessar Jaeger UI

Abra http://localhost:16686 no navegador.

### 4. Testar

```bash
# Iniciar a API
pnpm dev:api

# Fazer uma requisição
curl http://localhost:3006/health

# Ver o trace no Jaeger UI
# Service: flowforge-api
# Operation: GET /health
```

## Jaeger (Desenvolvimento)

### Recursos

- **All-in-One**: Collector, Query, Agent e UI em um container
- **Storage**: In-memory (perfeito para dev, não persiste)
- **UI**: Interface web intuitiva
- **OTLP Support**: Protocolo padrão OpenTelemetry

### Portas

| Porta | Serviço | Descrição |
|-------|---------|-----------|
| 16686 | UI | Interface web Jaeger |
| 4317 | OTLP gRPC | Receptor OTLP gRPC |
| 4318 | OTLP HTTP | Receptor OTLP HTTP (usado pela API) |
| 14268 | Jaeger HTTP | Endpoint Jaeger Thrift |
| 9411 | Zipkin | Compatibilidade Zipkin |

### Configuração de Sampling

Edite `jaeger/sampling.json` para ajustar taxas de amostragem:

```json
{
  "service_strategies": [
    {
      "service": "flowforge-api",
      "type": "probabilistic",
      "param": 1.0
    }
  ],
  "default_strategy": {
    "type": "probabilistic",
    "param": 0.1
  }
}
```

**Tipos de sampling:**
- `probabilistic`: Amostra X% de traces (param: 0.0-1.0)
- `rate_limiting`: Limite de traces por segundo
- `const`: Sempre ativa (param: 1) ou sempre desativa (param: 0)

### Queries no Jaeger

**Buscar por Service:**
```
Service: flowforge-api
```

**Buscar por Operation:**
```
Service: flowforge-api
Operation: agent.handleMessage
```

**Buscar por Tags:**
```
Service: flowforge-api
Tags: tenant.id=abc123
```

**Buscar traces com erros:**
```
Service: flowforge-api
Tags: error=true
```

**Buscar traces lentos:**
```
Service: flowforge-api
Min Duration: 1s
```

### Limites do Jaeger (Development)

- ⚠️ **Storage in-memory**: Traces são perdidos ao reiniciar
- ⚠️ **Limite de traces**: 10,000 traces max (configurável)
- ⚠️ **Não escalável**: Single instance only
- ✅ **Perfeito para**: Desenvolvimento local e debugging

## Grafana Tempo (Produção)

### Recursos

- **Scalable**: Projetado para produção
- **Storage**: Local, S3, GCS, Azure Blob
- **TraceQL**: Query language poderosa
- **Lower cost**: Armazenamento mais barato que Jaeger
- **No dependencies**: Não requer banco de dados separado

### Iniciar Tempo + Grafana

```bash
cd infra
docker-compose -f docker-compose.tracing.yml --profile tempo --profile grafana up -d
```

### Portas

| Porta | Serviço | Descrição |
|-------|---------|-----------|
| 3200 | Tempo API | API HTTP do Tempo |
| 4327 | OTLP gRPC | Receptor OTLP gRPC |
| 4328 | OTLP HTTP | Receptor OTLP HTTP |
| 3001 | Grafana | Interface web Grafana |

### Configurar API para Tempo

```bash
# apps/api/.env
OTEL_ENABLED=true
OTEL_SERVICE_NAME=flowforge-api
OTEL_EXPORTER_OTLP_ENDPOINT=http://localhost:4328/v1/traces
```

### TraceQL Queries

**Buscar por service:**
```traceql
{ service.name = "flowforge-api" }
```

**Buscar por span name:**
```traceql
{ name = "agent.handleMessage" }
```

**Buscar por atributos:**
```traceql
{ resource.service.name = "flowforge-api" && span.tenant.id = "abc123" }
```

**Buscar traces com duração > 1s:**
```traceql
{ duration > 1s }
```

**Buscar traces com erros:**
```traceql
{ status = error }
```

**Combinar condições:**
```traceql
{
  service.name = "flowforge-api" &&
  span.agent.id = "agent-123" &&
  duration > 500ms
}
```

### Storage Backends

#### Local (Development)

```yaml
storage:
  trace:
    backend: local
    local:
      path: /tmp/tempo/traces
```

#### S3 (Production)

```yaml
storage:
  trace:
    backend: s3
    s3:
      bucket: flowforge-traces
      endpoint: s3.amazonaws.com
      access_key: ${AWS_ACCESS_KEY_ID}
      secret_key: ${AWS_SECRET_ACCESS_KEY}
      insecure: false
```

#### GCS (Google Cloud)

```yaml
storage:
  trace:
    backend: gcs
    gcs:
      bucket_name: flowforge-traces
      chunk_buffer_size: 10485760
```

### Retention Policy

```yaml
compactor:
  compaction:
    block_retention: 168h # 7 days
```

## OTEL Collector (Produção Avançada)

Para ambientes de produção complexos, use OTEL Collector como camada intermediária:

### Benefícios

- **Sampling avançado**: Tail sampling, rate limiting
- **Batching**: Reduz chamadas de rede
- **Filtering**: Remove spans desnecessários
- **Routing**: Envie para múltiplos backends
- **Transformação**: Modifique atributos, nomes

### Iniciar Collector

```bash
cd infra
docker-compose -f docker-compose.tracing.yml --profile collector up -d
```

### Configurar API para Collector

```bash
# apps/api/.env
OTEL_ENABLED=true
OTEL_SERVICE_NAME=flowforge-api
OTEL_EXPORTER_OTLP_ENDPOINT=http://localhost:4338/v1/traces
```

### Arquitetura com Collector

```
┌─────────────┐
│  FlowForge  │
│     API     │
└──────┬──────┘
       │ OTLP
       │
┌──────▼──────────┐
│ OTEL Collector  │
│                 │
│ - Sampling      │
│ - Batching      │
│ - Filtering     │
└────┬──────┬─────┘
     │      │
     │      └──────────┐
     │                 │
┌────▼─────┐    ┌─────▼─────┐
│  Jaeger  │    │   Tempo   │
└──────────┘    └───────────┘
```

### Sampling Configuration

Edit `otel-collector/config.yaml`:

```yaml
processors:
  # Amostra 10% de traces normais
  probabilistic_sampler:
    sampling_percentage: 10.0

  # Tail sampling (decisões inteligentes)
  tail_sampling:
    policies:
      # Sempre mantém erros
      - name: errors-policy
        type: status_code
        status_code:
          status_codes: [ERROR]

      # Sempre mantém requisições lentas
      - name: latency-policy
        type: latency
        latency:
          threshold_ms: 1000

      # Amostra 10% do resto
      - name: probabilistic-policy
        type: probabilistic
        probabilistic:
          sampling_percentage: 10
```

## Grafana Dashboards

### Importar Dashboard

1. Acesse Grafana: http://localhost:3001
2. Dashboards → Import
3. Upload `grafana/dashboards/flowforge-traces.json`

### Queries Úteis

**Traces recentes:**
```
Service: flowforge-api
Time range: Last 15 minutes
```

**Latência P95 por operation:**
```
Service: flowforge-api
Group by: operation
Percentile: 95
```

**Erro rate:**
```
Service: flowforge-api
Status: ERROR
Group by: 5m
```

## Troubleshooting

### Traces não aparecem no Jaeger

**1. Verificar se OTEL está habilitado:**
```bash
# Deve mostrar logs de inicialização
grep "OpenTelemetry" apps/api/logs/app.log
```

**2. Verificar conexão com Jaeger:**
```bash
curl http://localhost:4318/v1/traces
# Deve retornar 405 (Method Not Allowed) - endpoint está ativo
```

**3. Verificar se spans estão sendo criados:**
```typescript
import { getTraceId } from '../tracing/tracing-helpers';
console.log('Trace ID:', getTraceId());
```

### Jaeger UI mostra "No traces found"

**1. Verificar intervalo de tempo:**
- Jaeger busca nas últimas horas por padrão
- Ajuste o time range no topo da UI

**2. Verificar sampling:**
- Sampling em 10% significa que só 1 em 10 traces aparece
- Aumente para 100% em dev: `"param": 1.0`

**3. Verificar service name:**
- Deve corresponder exatamente ao configurado (`flowforge-api`)
- Case-sensitive

### Traces incompletos (spans faltando)

**1. Verificar se todos os serviços estão enviando para o mesmo endpoint**

**2. Verificar propagação de trace context:**
```typescript
import { getTraceId, injectTraceContext } from '../tracing/tracing-helpers';

// Antes da requisição
const traceId = getTraceId();
console.log('Sending with trace ID:', traceId);

const headers = {};
injectTraceContext(headers);
console.log('Headers:', headers);
```

### Performance issues

**1. Reduzir sampling em produção:**
```json
{
  "default_strategy": {
    "type": "probabilistic",
    "param": 0.1
  }
}
```

**2. Usar OTEL Collector com batching**

**3. Desabilitar enhanced database reporting:**
```typescript
'@opentelemetry/instrumentation-pg': {
  enabled: true,
  enhancedDatabaseReporting: false,
}
```

## Production Deployment

### Checklist

- [ ] Use Tempo (não Jaeger) para storage escalável
- [ ] Configure S3/GCS backend para Tempo
- [ ] Use OTEL Collector para sampling e batching
- [ ] Configure retention policy (default: 7 dias)
- [ ] Ajuste sampling para 1-10% de traces
- [ ] Configure alertas para erro rates
- [ ] Setup backup de configurações
- [ ] Configure authentication no Grafana
- [ ] Use HTTPS para endpoints públicos
- [ ] Monitor resource usage (CPU, memory, storage)

### Exemplo: AWS Deployment

```yaml
# Tempo com S3
storage:
  trace:
    backend: s3
    s3:
      bucket: production-flowforge-traces
      region: us-east-1

# OTEL Collector com sampling
processors:
  probabilistic_sampler:
    sampling_percentage: 5.0  # 5% sampling

# Grafana com auth
environment:
  - GF_AUTH_ANONYMOUS_ENABLED=false
  - GF_SECURITY_ADMIN_PASSWORD=${ADMIN_PASSWORD}
```

## Referências

- [Jaeger Documentation](https://www.jaegertracing.io/docs/)
- [Grafana Tempo Documentation](https://grafana.com/docs/tempo/)
- [OTEL Collector Configuration](https://opentelemetry.io/docs/collector/configuration/)
- [TraceQL Language](https://grafana.com/docs/tempo/latest/traceql/)
