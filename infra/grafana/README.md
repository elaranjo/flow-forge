# Grafana Dashboards for FlowForge

Este diretório contém dashboards do Grafana prontos para import para visualizar métricas do FlowForge.

## 📊 Dashboards Disponíveis

### 1. Business Metrics Dashboard
- **Arquivo**: `business-metrics.json`
- **Descrição**: Visão geral de métricas de negócio (workflows, agents, tools, CRM)
- **Data Sources**: Prometheus (OpenTelemetry metrics em `localhost:9464/metrics`)

### 2. System Health Dashboard
- **Arquivo**: `system-health.json`
- **Descrição**: API, Web process, Prisma, webhooks, outbox, Temporal Server e worker, filas BullMQ e disponibilidade do caminho Redis das filas
- **Data Source**: Prometheus (scrapes locais em `infra/prometheus/prometheus.yml`)

### 3. Temporal Worker Dashboard
- **Arquivo**: `temporal-worker.json`
- **Descrição**: prontidão, uptime do processo e despacho da outbox Temporal
- **Data Source**: Prometheus (scrape do worker em `localhost:3009/metrics` e do Temporal Server em `temporal:8000/metrics` no Docker Compose local)

## 🚀 Quick Start

### 1. Iniciar Stack de Observabilidade

```bash
docker compose -f infra/docker-compose.yml up -d temporal
docker compose -f infra/docker-compose.tracing.yml --profile prometheus --profile grafana up -d prometheus grafana
```

O primeiro comando cria a rede compartilhada `flowforge-network`. O endpoint do
Temporal é coletado somente dentro dessa rede; sua porta de métricas não é
publicada no host. O estado do scrape no dashboard não substitui um alerta de VM
fora da janela aprovada, que depende de um sinal schedule-aware ainda pendente.

Acesse: http://localhost:3000 (admin/admin)

### 2. Configurar Prometheus Data Source

No Grafana:
1. **Configuration → Data Sources → Add data source**
2. Selecione **Prometheus**
3. Configure:
   - **Name**: Prometheus-OTel
   - **URL**: `http://host.docker.internal:9464/metrics` (métricas OpenTelemetry)
   - **Access**: Server (default)
4. **Save & Test**

Adicione outro data source para métricas HTTP:
- **Name**: Prometheus-HTTP
- **URL**: `http://host.docker.internal:3006/metrics`

### 3. Importar Dashboards

1. **Dashboards → Import**
2. Clique em **Upload JSON file**
3. Selecione o dashboard desejado (ex: `business-metrics.json`, `system-health.json` ou `temporal-worker.json`)
4. Selecione o data source apropriado
5. Clique em **Import**

## 📈 Métricas Disponíveis

### Workflow Metrics (OpenTelemetry - porta 9464)

```promql
# Total de execuções de workflows por status
flowforge_api_workflow_executions_total

# Duração de execução de workflows (P50, P95, P99)
histogram_quantile(0.95, rate(flowforge_api_workflow_execution_duration_seconds_bucket[5m]))

# Workflows ativos no momento
flowforge_api_active_workflow_executions

# Nodes executados por tipo
flowforge_api_workflow_nodes_executed_total
```

### Agent Metrics (OpenTelemetry - porta 9464)

```promql
# Mensagens processadas por agente
flowforge_api_agent_messages_total

# Tempo de resposta do agente (P95)
histogram_quantile(0.95, rate(flowforge_api_agent_message_duration_seconds_bucket[5m]))

# Tokens de LLM consumidos
flowforge_api_llm_tokens_total

# Latência de chamadas LLM
flowforge_api_llm_api_duration_seconds
```

### Tool Metrics (OpenTelemetry - porta 9464)

```promql
# Execuções de tools por nome
flowforge_api_tool_executions_total

# Duração de execução de tools
flowforge_api_tool_execution_duration_seconds

# Tools ativos
flowforge_api_active_tool_executions
```

### CRM Metrics (OpenTelemetry - porta 9464)

```promql
# Leads criados
flowforge_api_leads_created_total

# Deals criados por pipeline
flowforge_api_deals_created_total

# Valor médio de deals
flowforge_api_deal_value_cents
```

### HTTP Metrics (prom-client - porta 3006)

```promql
# Requisições HTTP por rota
flowforge_api_http_requests_total

# Latência HTTP (P95)
histogram_quantile(0.95, rate(flowforge_api_http_request_duration_seconds_bucket[5m]))

# Taxa de erros HTTP (5xx)
sum(rate(flowforge_api_http_requests_total{status_code=~"5.."}[5m]))
```

### BullMQ e Redis das filas (OpenTelemetry - porta 9464)

As métricas usam somente os nomes fixos `agent_messages` e `analytics`. `bullmq_queue_scrape_success` confirma que a última consulta de estado da fila respondeu pelo caminho Redis usado pelo BullMQ; não representa outras conexões Redis de cache ou pub/sub.

```promql
# Jobs atuais por fila e estado
flowforge_api_bullmq_queue_jobs

# Sucesso da leitura de estado da fila/Redis
flowforge_api_bullmq_queue_scrape_success

# Taxa de tentativas de execução com erro
sum by (queue) (rate(flowforge_api_bullmq_job_executions_total{status="error"}[5m]))

# Latência P95 por fila
histogram_quantile(0.95, sum by (le, queue) (rate(flowforge_api_bullmq_job_duration_seconds_bucket[5m])))
```

## 🎨 Painéis Recomendados

### Business Metrics Dashboard

**Row 1: Workflows**
- Total Workflow Executions (Counter)
- Workflow Success Rate (Gauge)
- Workflow Duration P95 (Graph)
- Active Workflows (Stat)

**Row 2: Agents**
- Agent Messages Processed (Counter)
- Agent Response Time P95 (Graph)
- LLM Token Usage (Graph)
- Active Agent Sessions (Stat)

**Row 3: Tools**
- Tool Executions by Type (Bar Chart)
- Tool Success Rate (Gauge)
- Tool Duration P95 (Graph)

**Row 4: CRM**
- Leads Created (Time Series)
- Deals Created by Pipeline (Bar Chart)
- Deal Value Distribution (Histogram)

### System Health Dashboard

**Row 1: HTTP**
- Request Rate (Graph)
- Response Time P50/P95/P99 (Graph)
- Error Rate (Graph)
- Requests by Route (Table)

**Row 2: Database**
- Query Rate (Graph)
- Query Duration P95 (Graph)
- Slow Queries (Table)

**Row 3: Webhooks**
- Webhook Events (Counter)
- Webhook Processing Time (Graph)
- Webhook Errors (Counter)

## 🔍 Queries Úteis

### Top 5 Slowest Workflows

```promql
topk(5,
  histogram_quantile(0.95,
    rate(flowforge_api_workflow_execution_duration_seconds_bucket[5m])
  ) by (workflow_type)
)
```

### LLM Token Cost Estimation

```promql
# Tokens por hora
sum(rate(flowforge_api_llm_tokens_total[1h])) * 3600
```

### Workflow Success Rate

```promql
sum(rate(flowforge_api_workflow_executions_total{status="success"}[5m]))
/
sum(rate(flowforge_api_workflow_executions_total[5m])) * 100
```

### P95 Latency por Rota HTTP

```promql
histogram_quantile(0.95,
  sum by (route, le) (
    rate(flowforge_api_http_request_duration_seconds_bucket[5m])
  )
)
```

## 🔧 Configuração Avançada

### Alertas Recomendados

Crie alertas no Grafana para:

**Workflows:**
- Workflow error rate > 5%
- Workflow P95 duration > 30s

**Agents:**
- LLM API timeout rate > 1%
- Agent response time P95 > 10s

**HTTP:**
- 5xx error rate > 1%
- P95 latency > 3s

**Database:**
- Query P95 duration > 1s

### Variáveis de Dashboard

Use variáveis do Grafana para filtros dinâmicos:

```
tenant_id = label_values(flowforge_api_workflow_executions_total, tenant_id)
workflow_type = label_values(flowforge_api_workflow_executions_total, workflow_type)
agent_type = label_values(flowforge_api_agent_messages_total, agent_type)
```

## 📚 Referências

- [Grafana Documentation](https://grafana.com/docs/grafana/latest/)
- [Prometheus Query Examples](https://prometheus.io/docs/prometheus/latest/querying/examples/)
- [OpenTelemetry Metrics](https://opentelemetry.io/docs/specs/otel/metrics/)
