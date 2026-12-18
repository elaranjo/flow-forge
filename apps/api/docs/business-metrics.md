# Business Metrics with OpenTelemetry

Este documento explica como usar as métricas de negócio customizadas do FlowForge com OpenTelemetry e Prometheus.

## Visão Geral

FlowForge implementa métricas de negócio customizadas usando OpenTelemetry Metrics API com exportador Prometheus:

- ✅ **Workflows**: execuções, duração, nodes, sucesso/falha
- ✅ **Agents**: mensagens, tempo de resposta, sessões ativas
- ✅ **LLM**: tokens consumidos, latência de API calls
- ✅ **Tools**: execuções, duração, tipos
- ✅ **CRM**: leads, deals, valores
- ✅ **Integrações**: webhooks, processamento
- ✅ **Database**: queries, latência

Todas as métricas são expostas em **http://localhost:9464/metrics** no formato Prometheus.

## Quick Start

### 1. Importar Métricas

```typescript
import {
  workflowExecutionsTotal,
  recordWorkflowDuration,
  agentMessagesTotal,
  recordAgentMessageDuration,
  toolExecutionsTotal,
  recordToolExecutionDuration,
  llmTokensTotal,
  recordLlmApiDuration,
} from '../metrics/business-metrics';
```

### 2. Incrementar Contadores

```typescript
// Workflow executado com sucesso
workflowExecutionsTotal.add(1, {
  status: 'success',
  workflow_type: 'email',
  tenant_id: tenant.id,
});

// Agent processou mensagem
agentMessagesTotal.add(1, {
  agent_type: 'customer-support',
  status: 'success',
  tenant_id: tenant.id,
});

// Tool executado
toolExecutionsTotal.add(1, {
  tool_name: 'send_email',
  status: 'success',
  tenant_id: tenant.id,
});
```

### 3. Registrar Durações

```typescript
const startTime = Date.now();

// ... execute operation ...

const duration = Date.now() - startTime;

// Record workflow duration
recordWorkflowDuration(duration, {
  workflow_id: workflow.id,
  status: 'success',
  workflow_type: 'email',
  tenant_id: tenant.id,
});
```

## 📊 Métricas Disponíveis

### Workflow Metrics

#### `flowforge_api_workflow_executions_total` (Counter)

Total de execuções de workflows.

**Labels:**
- `status`: success | error | timeout
- `workflow_type`: tipo do workflow
- `tenant_id`: ID do tenant

**Exemplo:**

```typescript
import { workflowExecutionsTotal } from '../metrics/business-metrics';

// Success
workflowExecutionsTotal.add(1, {
  status: 'success',
  workflow_type: 'email_campaign',
  tenant_id: tenant.id,
});

// Error
workflowExecutionsTotal.add(1, {
  status: 'error',
  workflow_type: 'data_sync',
  tenant_id: tenant.id,
});
```

#### `flowforge_api_workflow_execution_duration_seconds` (Histogram)

Duração de execução de workflows em segundos.

**Labels:**
- `workflow_id`: ID do workflow
- `status`: success | error | timeout
- `workflow_type`: tipo do workflow
- `tenant_id`: ID do tenant

**Exemplo:**

```typescript
import { recordWorkflowDuration } from '../metrics/business-metrics';

const startTime = Date.now();
try {
  await executeWorkflow(workflow);
  const duration = Date.now() - startTime;

  recordWorkflowDuration(duration, {
    workflow_id: workflow.id,
    status: 'success',
    workflow_type: workflow.type,
    tenant_id: tenant.id,
  });
} catch (error) {
  const duration = Date.now() - startTime;

  recordWorkflowDuration(duration, {
    workflow_id: workflow.id,
    status: 'error',
    workflow_type: workflow.type,
    tenant_id: tenant.id,
  });
}
```

#### `flowforge_api_active_workflow_executions` (UpDownCounter)

Número de workflows atualmente em execução.

**Labels:**
- `tenant_id`: ID do tenant
- `workflow_type`: tipo do workflow

**Exemplo:**

```typescript
import { activeWorkflowExecutions } from '../metrics/business-metrics';

// Workflow started
activeWorkflowExecutions.add(1, {
  tenant_id: tenant.id,
  workflow_type: 'email_campaign',
});

try {
  await executeWorkflow(workflow);
} finally {
  // Workflow finished (success or error)
  activeWorkflowExecutions.add(-1, {
    tenant_id: tenant.id,
    workflow_type: 'email_campaign',
  });
}
```

#### `flowforge_api_workflow_nodes_executed_total` (Counter)

Total de nodes de workflow executados.

**Labels:**
- `node_type`: TRIGGER | ACTION | CONDITION | LOOP
- `status`: success | error

**Exemplo:**

```typescript
import { workflowNodesExecuted } from '../metrics/business-metrics';

// Node executed successfully
workflowNodesExecuted.add(1, {
  node_type: 'ACTION',
  status: 'success',
});

// Node failed
workflowNodesExecuted.add(1, {
  node_type: 'CONDITION',
  status: 'error',
});
```

### Agent Metrics

#### `flowforge_api_agent_messages_total` (Counter)

Total de mensagens processadas por agents.

**Labels:**
- `agent_type`: tipo do agent
- `status`: success | error
- `tenant_id`: ID do tenant

**Exemplo:**

```typescript
import { agentMessagesTotal } from '../metrics/business-metrics';

agentMessagesTotal.add(1, {
  agent_type: 'customer-support',
  status: 'success',
  tenant_id: tenant.id,
});
```

#### `flowforge_api_agent_message_duration_seconds` (Histogram)

Tempo de processamento de mensagens de agents.

**Labels:**
- `agent_type`: tipo do agent
- `status`: success | error
- `tenant_id`: ID do tenant

**Exemplo:**

```typescript
import { recordAgentMessageDuration } from '../metrics/business-metrics';

const startTime = Date.now();
try {
  await agent.handleMessage(message);
  const duration = Date.now() - startTime;

  recordAgentMessageDuration(duration, {
    agent_type: 'sales',
    status: 'success',
    tenant_id: tenant.id,
  });
} catch (error) {
  const duration = Date.now() - startTime;

  recordAgentMessageDuration(duration, {
    agent_type: 'sales',
    status: 'error',
    tenant_id: tenant.id,
  });
}
```

#### `flowforge_api_active_agent_sessions` (UpDownCounter)

Número de sessões de agent ativas.

**Exemplo:**

```typescript
import { activeAgentSessions } from '../metrics/business-metrics';

// Session started
activeAgentSessions.add(1, {
  agent_type: 'support',
  tenant_id: tenant.id,
});

// Session ended
activeAgentSessions.add(-1, {
  agent_type: 'support',
  tenant_id: tenant.id,
});
```

### LLM Metrics

#### `flowforge_api_llm_tokens_total` (Counter)

Total de tokens consumidos de LLMs.

**Labels:**
- `provider`: openai | anthropic | ollama
- `model`: nome do modelo
- `token_type`: input | output

**Exemplo:**

```typescript
import { llmTokensTotal } from '../metrics/business-metrics';

// Input tokens
llmTokensTotal.add(response.usage.inputTokens, {
  provider: 'openai',
  model: 'gpt-4',
  token_type: 'input',
});

// Output tokens
llmTokensTotal.add(response.usage.outputTokens, {
  provider: 'openai',
  model: 'gpt-4',
  token_type: 'output',
});
```

#### `flowforge_api_llm_api_duration_seconds` (Histogram)

Latência de chamadas de API LLM.

**Labels:**
- `provider`: openai | anthropic | ollama
- `model`: nome do modelo
- `status`: success | error | timeout

**Exemplo:**

```typescript
import { recordLlmApiDuration } from '../metrics/business-metrics';

const startTime = Date.now();
try {
  const response = await llm.chat(messages);
  const duration = Date.now() - startTime;

  recordLlmApiDuration(duration, {
    provider: 'anthropic',
    model: 'claude-3-opus',
    status: 'success',
  });

  // Also record tokens
  llmTokensTotal.add(response.usage.inputTokens, {
    provider: 'anthropic',
    model: 'claude-3-opus',
    token_type: 'input',
  });
} catch (error) {
  const duration = Date.now() - startTime;

  recordLlmApiDuration(duration, {
    provider: 'anthropic',
    model: 'claude-3-opus',
    status: error.name === 'TimeoutError' ? 'timeout' : 'error',
  });
}
```

### Tool Metrics

#### `flowforge_api_tool_executions_total` (Counter)

Total de execuções de tools.

**Labels:**
- `tool_name`: nome da tool
- `status`: success | error | timeout
- `tenant_id`: ID do tenant

**Exemplo:**

```typescript
import { toolExecutionsTotal } from '../metrics/business-metrics';

toolExecutionsTotal.add(1, {
  tool_name: 'send_email',
  status: 'success',
  tenant_id: tenant.id,
});
```

#### `flowforge_api_tool_execution_duration_seconds` (Histogram)

Duração de execução de tools.

**Exemplo:**

```typescript
import { recordToolExecutionDuration } from '../metrics/business-metrics';

const startTime = Date.now();
try {
  await executeTool(tool);
  const duration = Date.now() - startTime;

  recordToolExecutionDuration(duration, {
    tool_name: tool.name,
    status: 'success',
    tenant_id: tenant.id,
  });
} catch (error) {
  const duration = Date.now() - startTime;

  recordToolExecutionDuration(duration, {
    tool_name: tool.name,
    status: 'timeout',
    tenant_id: tenant.id,
  });
}
```

### CRM Metrics

#### `flowforge_api_leads_created_total` (Counter)

Total de leads criados.

**Labels:**
- `source`: web | api | import
- `status`: new | qualified | contacted
- `tenant_id`: ID do tenant

**Exemplo:**

```typescript
import { leadsCreatedTotal } from '../metrics/business-metrics';

leadsCreatedTotal.add(1, {
  source: 'web',
  status: 'new',
  tenant_id: tenant.id,
});
```

#### `flowforge_api_deals_created_total` (Counter)

Total de deals criados.

**Labels:**
- `pipeline`: nome do pipeline
- `stage`: nome do stage
- `tenant_id`: ID do tenant

**Exemplo:**

```typescript
import { dealsCreatedTotal } from '../metrics/business-metrics';

dealsCreatedTotal.add(1, {
  pipeline: 'sales',
  stage: 'proposal',
  tenant_id: tenant.id,
});
```

#### `flowforge_api_deal_value_cents` (Histogram)

Valor de deals em centavos (para distribuição).

**Labels:**
- `pipeline`: nome do pipeline
- `stage`: nome do stage
- `currency`: BRL | USD | EUR
- `tenant_id`: ID do tenant

**Exemplo:**

```typescript
import { recordDealValue } from '../metrics/business-metrics';

// Deal de R$ 10.000,00 = 1000000 centavos
recordDealValue(1000000, {
  pipeline: 'enterprise',
  stage: 'negotiation',
  currency: 'BRL',
  tenant_id: tenant.id,
});
```

### Integration Metrics

#### `flowforge_api_webhook_events_total` (Counter)

Total de eventos de webhook recebidos.

**Labels:**
- `source`: telegram | twilio | stripe | custom
- `status`: success | error

**Exemplo:**

```typescript
import { webhookEventsTotal } from '../metrics/business-metrics';

webhookEventsTotal.add(1, {
  source: 'telegram',
  status: 'success',
});
```

#### `flowforge_api_webhook_processing_duration_seconds` (Histogram)

Tempo de processamento de webhooks.

**Exemplo:**

```typescript
import { recordWebhookProcessingDuration } from '../metrics/business-metrics';

const startTime = Date.now();
try {
  await processWebhook(payload);
  const duration = Date.now() - startTime;

  recordWebhookProcessingDuration(duration, {
    source: 'stripe',
    status: 'success',
  });
} catch (error) {
  const duration = Date.now() - startTime;

  recordWebhookProcessingDuration(duration, {
    source: 'stripe',
    status: 'error',
  });
}
```

### Database Metrics

#### `flowforge_api_database_queries_total` (Counter)

Total de queries executadas.

**Labels:**
- `operation`: select | insert | update | delete
- `model`: nome do modelo Prisma
- `status`: success | error

**Exemplo:**

```typescript
import { databaseQueriesTotal } from '../metrics/business-metrics';

databaseQueriesTotal.add(1, {
  operation: 'select',
  model: 'User',
  status: 'success',
});
```

#### `flowforge_api_database_query_duration_seconds` (Histogram)

Latência de queries.

**Exemplo:**

```typescript
import { recordDatabaseQueryDuration } from '../metrics/business-metrics';

const startTime = Date.now();
const users = await prisma.user.findMany();
const duration = Date.now() - startTime;

recordDatabaseQueryDuration(duration, {
  operation: 'select',
  model: 'User',
});
```

## 🎯 Padrões de Uso

### Padrão: Workflow Execution

```typescript
import {
  workflowExecutionsTotal,
  activeWorkflowExecutions,
  recordWorkflowDuration,
  workflowNodesExecuted,
} from '../metrics/business-metrics';

async function executeWorkflow(workflow: Workflow) {
  const startTime = Date.now();

  // Mark workflow as active
  activeWorkflowExecutions.add(1, {
    tenant_id: workflow.tenantId,
    workflow_type: workflow.type,
  });

  try {
    // Execute workflow nodes
    for (const node of workflow.nodes) {
      await executeNode(node);

      // Track node execution
      workflowNodesExecuted.add(1, {
        node_type: node.type,
        status: 'success',
      });
    }

    const duration = Date.now() - startTime;

    // Record success metrics
    workflowExecutionsTotal.add(1, {
      status: 'success',
      workflow_type: workflow.type,
      tenant_id: workflow.tenantId,
    });

    recordWorkflowDuration(duration, {
      workflow_id: workflow.id,
      status: 'success',
      workflow_type: workflow.type,
      tenant_id: workflow.tenantId,
    });
  } catch (error) {
    const duration = Date.now() - startTime;

    // Record error metrics
    workflowExecutionsTotal.add(1, {
      status: 'error',
      workflow_type: workflow.type,
      tenant_id: workflow.tenantId,
    });

    recordWorkflowDuration(duration, {
      workflow_id: workflow.id,
      status: 'error',
      workflow_type: workflow.type,
      tenant_id: workflow.tenantId,
    });

    throw error;
  } finally {
    // Mark workflow as no longer active
    activeWorkflowExecutions.add(-1, {
      tenant_id: workflow.tenantId,
      workflow_type: workflow.type,
    });
  }
}
```

### Padrão: Agent Message Processing

```typescript
import {
  agentMessagesTotal,
  activeAgentSessions,
  recordAgentMessageDuration,
  llmTokensTotal,
  recordLlmApiDuration,
} from '../metrics/business-metrics';

async function handleAgentMessage(message: Message, agent: Agent) {
  const startTime = Date.now();

  // Track active session
  activeAgentSessions.add(1, {
    agent_type: agent.type,
    tenant_id: agent.tenantId,
  });

  try {
    // Call LLM
    const llmStart = Date.now();
    const response = await llm.chat(messages);
    const llmDuration = Date.now() - llmStart;

    // Track LLM metrics
    recordLlmApiDuration(llmDuration, {
      provider: 'openai',
      model: 'gpt-4',
      status: 'success',
    });

    llmTokensTotal.add(response.usage.inputTokens, {
      provider: 'openai',
      model: 'gpt-4',
      token_type: 'input',
    });

    llmTokensTotal.add(response.usage.outputTokens, {
      provider: 'openai',
      model: 'gpt-4',
      token_type: 'output',
    });

    const totalDuration = Date.now() - startTime;

    // Track agent metrics
    agentMessagesTotal.add(1, {
      agent_type: agent.type,
      status: 'success',
      tenant_id: agent.tenantId,
    });

    recordAgentMessageDuration(totalDuration, {
      agent_type: agent.type,
      status: 'success',
      tenant_id: agent.tenantId,
    });

    return response;
  } catch (error) {
    const totalDuration = Date.now() - startTime;

    agentMessagesTotal.add(1, {
      agent_type: agent.type,
      status: 'error',
      tenant_id: agent.tenantId,
    });

    recordAgentMessageDuration(totalDuration, {
      agent_type: agent.type,
      status: 'error',
      tenant_id: agent.tenantId,
    });

    throw error;
  } finally {
    activeAgentSessions.add(-1, {
      agent_type: agent.type,
      tenant_id: agent.tenantId,
    });
  }
}
```

## 📈 Visualização

### Grafana Dashboard

Acesse o dashboard pré-configurado:
1. Inicie o stack: `docker-compose -f infra/docker-compose.tracing.yml --profile prometheus up -d`
2. Abra Grafana: http://localhost:3001
3. Dashboard "FlowForge - Business Metrics" já estará carregado automaticamente

### PromQL Queries

**Taxa de sucesso de workflows:**

```promql
sum(rate(flowforge_api_workflow_executions_total{status="success"}[5m]))
/
sum(rate(flowforge_api_workflow_executions_total[5m])) * 100
```

**P95 de duração de workflows:**

```promql
histogram_quantile(0.95,
  sum(rate(flowforge_api_workflow_execution_duration_seconds_bucket[5m])) by (le)
)
```

**Top 5 tools mais usados:**

```promql
topk(5, sum(rate(flowforge_api_tool_executions_total[5m])) by (tool_name))
```

**LLM tokens por hora:**

```promql
sum(rate(flowforge_api_llm_tokens_total[5m])) by (provider, model) * 3600
```

## 🚨 Alertas Recomendados

### Workflow Error Rate

```yaml
- alert: HighWorkflowErrorRate
  expr: |
    (
      sum(rate(flowforge_api_workflow_executions_total{status="error"}[5m]))
      /
      sum(rate(flowforge_api_workflow_executions_total[5m]))
    ) * 100 > 5
  for: 5m
  labels:
    severity: warning
  annotations:
    summary: "High workflow error rate"
    description: "{{ $value }}% of workflows are failing"
```

### Slow Agent Response

```yaml
- alert: SlowAgentResponse
  expr: |
    histogram_quantile(0.95,
      sum(rate(flowforge_api_agent_message_duration_seconds_bucket[5m])) by (le)
    ) > 10
  for: 10m
  labels:
    severity: warning
  annotations:
    summary: "Slow agent responses detected"
    description: "P95 response time is {{ $value }}s"
```

## Best Practices

### ✅ DO

**1. Sempre registre duração e contadores juntos:**

```typescript
// ✅ Good
workflowExecutionsTotal.add(1, { status: 'success' });
recordWorkflowDuration(duration, { workflow_id, status: 'success' });
```

**2. Use labels consistentes:**

```typescript
// ✅ Good - consistent labels
const labels = { tenant_id: tenant.id, workflow_type: 'email' };
workflowExecutionsTotal.add(1, { ...labels, status: 'success' });
recordWorkflowDuration(duration, { workflow_id, ...labels, status: 'success' });
```

**3. Registre métricas em try/catch/finally:**

```typescript
// ✅ Good
activeWorkflowExecutions.add(1, labels);
try {
  await execute();
  workflowExecutionsTotal.add(1, { ...labels, status: 'success' });
} catch (error) {
  workflowExecutionsTotal.add(1, { ...labels, status: 'error' });
} finally {
  activeWorkflowExecutions.add(-1, labels);
}
```

### ❌ DON'T

**1. Não crie labels com alta cardinalidade:**

```typescript
// ❌ Bad - unique IDs create too many time series
workflowExecutionsTotal.add(1, {
  workflow_id: workflow.id,  // ❌ Thousands of unique IDs
  user_id: user.id,          // ❌ Thousands of unique IDs
});

// ✅ Good - use workflow_type instead
workflowExecutionsTotal.add(1, {
  workflow_type: workflow.type,  // ✅ Few unique types
});
```

**2. Não registre PII (dados pessoais):**

```typescript
// ❌ Bad - PII in labels
agentMessagesTotal.add(1, {
  user_email: user.email,  // ❌ PII
  user_name: user.name,    // ❌ PII
});

// ✅ Good - use IDs or types
agentMessagesTotal.add(1, {
  agent_type: 'support',
  tenant_id: tenant.id,
});
```

**3. Não esqueça de decrementar UpDownCounters:**

```typescript
// ❌ Bad - missing decrement
activeWorkflowExecutions.add(1, labels);
await execute();
// Missing: activeWorkflowExecutions.add(-1, labels);

// ✅ Good - always decrement in finally
try {
  activeWorkflowExecutions.add(1, labels);
  await execute();
} finally {
  activeWorkflowExecutions.add(-1, labels);
}
```

## Troubleshooting

### Métricas não aparecem no Grafana

**1. Verifique se o Prometheus está coletando:**

```bash
# Abra Prometheus UI
open http://localhost:9090

# Verifique targets
# Status → Targets → flowforge-api-otel should be UP
```

**2. Verifique se as métricas estão sendo expostas:**

```bash
curl http://localhost:9464/metrics | grep flowforge_api
```

**3. Verifique se a aplicação está rodando:**

```bash
curl http://localhost:3006/health
```

### Valores estranhos nas métricas

**Histogramas mostrando valores muito altos:**
- Verifique se você está convertendo ms para segundos: `durationMs / 1000`

**Counters crescendo muito rápido:**
- Use `rate()` no PromQL: `rate(metric[5m])`
- Não use valores absolutos de counters em gráficos

**UpDownCounters ficando negativos:**
- Certifique-se de sempre decrementar no `finally`
- Verifique se o app não crashou sem decrementar

## Referências

- [OpenTelemetry Metrics](https://opentelemetry.io/docs/specs/otel/metrics/)
- [Prometheus Best Practices](https://prometheus.io/docs/practices/)
- [Grafana Dashboards](https://grafana.com/docs/grafana/latest/dashboards/)
