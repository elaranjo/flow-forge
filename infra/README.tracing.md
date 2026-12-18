# Tracing Quick Start

Guia rápido para iniciar distributed tracing no FlowForge.

## 🚀 Start em 3 Passos

O Prometheus coleta métricas do Temporal pela rede Docker compartilhada
`flowforge-network`. Primeiro crie essa rede e inicie o Temporal pelo Compose
principal; depois inicie o perfil Prometheus do Compose de observabilidade:

```bash
docker compose -f infra/docker-compose.yml up -d temporal
docker compose -f infra/docker-compose.tracing.yml --profile prometheus up -d prometheus
```

O endpoint de métricas do Temporal fica acessível apenas dentro dessa rede; a
porta não é publicada no host.

### 1. Iniciar Jaeger

```bash
cd infra
docker-compose -f docker-compose.tracing.yml up -d jaeger
```

### 2. Habilitar tracing na API

```bash
# apps/api/.env
OTEL_ENABLED=true
```

### 3. Acessar Jaeger UI

Abra: http://localhost:16686

## 📊 Ver Seus Traces

1. **Service**: Selecione `flowforge-api`
2. **Operation**: Selecione uma operação (ex: `agent.handleMessage`)
3. **Find Traces**: Clique para buscar

## 🔍 Buscar Traces Específicos

**Por Tenant:**
```
Tags: tenant.id=<tenant-id>
```

**Por Agent:**
```
Tags: agent.id=<agent-id>
```

**Traces com Erro:**
```
Tags: error=true
```

**Traces Lentos:**
```
Min Duration: 1s
```

## 🎯 Operações Principais

| Operation | Descrição |
|-----------|-----------|
| `agent.handleMessage` | Execução completa de mensagem |
| `agent.llmLoop` | Loop de LLM com tools |
| `tool.execute` | Execução de tool individual |
| `llm.chat` | Chamada ao LLM provider |

## 📈 Monitoramento

Veja métricas em tempo real:
- Latência P50/P95/P99
- Error rate
- Throughput (requests/s)
- Tool execution time

## 🛑 Parar Tudo

```bash
docker-compose -f docker-compose.tracing.yml down
```

## 📖 Documentação Completa

Ver [TRACING_SETUP.md](./TRACING_SETUP.md) para:
- Setup de produção com Tempo
- Grafana dashboards
- OTEL Collector configuration
- TraceQL queries
- Troubleshooting

## 🏗️ Arquitetura

```
┌──────────────┐
│  FlowForge   │  OTLP/HTTP
│     API      ├──────────┐
└──────────────┘          │
                          ▼
                    ┌──────────┐
                    │  Jaeger  │
                    │  :16686  │
                    └──────────┘
```

## 💡 Dicas

- **Desenvolvimento**: Use Jaeger (in-memory, fácil)
- **Produção**: Use Tempo (escalável, S3 storage)
- **Sampling**: 100% em dev, 1-10% em prod
- **Retention**: Default 48h (ajustável)
