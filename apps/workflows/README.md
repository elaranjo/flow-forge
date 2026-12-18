# Workflows (Temporal Worker)

Worker Temporal que executa workflows de automação do FlowForge no task queue
`flowforge-workflows` (configurável via `TEMPORAL_TASK_QUEUE`).

## Como funciona

- `worker.ts` conecta ao Temporal (via `NativeConnection`), registra todos os
  workflows de `workflows/index.ts` e todas as activities de
  `activities/index.ts`, e expõe um health check HTTP na porta 3009.
- Activities chamam a API FlowForge via REST (`/api/workflows/actions/*`)
  autenticadas com um tenant JWT. Elas **lançam erro** em respostas non-2xx,
  para que o Temporal retry de verdade.

## Variáveis de ambiente do worker

| Variável | Descrição |
|---|---|
| `TEMPORAL_ADDRESS` | Endereço do Temporal (default `localhost:7233`) |
| `TEMPORAL_TASK_QUEUE` | Task queue (default `flowforge-workflows`) |
| `TEMPORAL_NAMESPACE` | Namespace Temporal (default `default`) |
| `API_URL` | Base URL da API FlowForge (ex.: `http://localhost:3006`) |
| `WORKFLOWS_API_JWT` | Tenant JWT usado pelas activities para autenticar na API |
| `SEQUENCE_WORKER_TOKEN` | Segredo compartilhado para chamadas internas de execução de sequências; deve ser igual no worker e na API |
| `TEMPORAL_OUTBOX_TOKEN` | Segredo dedicado para o worker solicitar a drenagem da outbox; deve ser igual no worker e na API |

## Workflows registrados

| Workflow | Descrição |
|---|---|
| `leadWelcomeSequence` (*demo*) | Email de boas-vindas para um lead |
| `leadOnboarding` | Email de onboarding do lead com tenantId/email do input |
| `dealWonNotification` | Notifica deal ganho e cria task de follow-up pós-venda |
| `taskReminder` | Notifica lembrete de vencimento de task |
| `salesSequenceWorkflow` | Executa etapas duráveis de e-mail com pausa, retomada e cancelamento |

## Activities

| Activity | Endpoint da API |
|---|---|
| `sendEmail` | `POST /api/workflows/actions/email` |
| `sendNotification` | `POST /api/workflows/actions/notification` |
| `createTask` | `POST /api/workflows/actions/task` |
| `log` | (console) |
| `executeSalesSequenceStep` | `POST /api/internal/sales-sequences/:executionId/steps/:stepId/send` |
| `finishSalesSequenceExecution` | `POST /api/internal/sales-sequences/:executionId/finish` |

Comportamentos novos devem ser implementados como workflows nesta pasta e
exportados por `workflows/index.ts`; o worker os registra automaticamente.

## Comandos

```bash
pnpm --filter @flowforge/workflows dev   # ts-node-dev worker.ts
pnpm --filter @flowforge/workflows typecheck
pnpm --filter @flowforge/workflows build
```
