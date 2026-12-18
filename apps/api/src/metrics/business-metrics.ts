import { getMeter } from './metrics';
import { logger } from '../logging/winston-logger';
import type { Counter, Histogram, UpDownCounter, Meter } from '@opentelemetry/api';

/**
 * Business Metrics for FlowForge
 *
 * This module provides OpenTelemetry metrics for tracking business-level
 * operations across workflows, agents, and tools.
 *
 * Metrics are exposed on the /metrics endpoint (port 9464) in Prometheus format.
 *
 * Usage:
 * ```typescript
 * import { initializeBusinessMetrics } from './metrics/business-metrics';
 * import { workflowExecutionsTotal, recordWorkflowDuration } from './metrics/business-metrics';
 *
 * // Initialize once at app startup (after initializeMetrics())
 * initializeBusinessMetrics();
 *
 * // Use metrics
 * workflowExecutionsTotal.add(1, { status: 'success', workflow_type: 'email' });
 * recordWorkflowDuration(duration, { workflow_id: '123', status: 'success' });
 * ```
 */

let meter: Meter;

// Metrics instances (initialized by initializeBusinessMetrics())
let _workflowExecutionsTotal: Counter;
let _workflowExecutionDuration: Histogram;
let _activeWorkflowExecutions: UpDownCounter;
let _workflowNodesExecuted: Counter;
let _agentMessagesTotal: Counter;
let _agentMessageDuration: Histogram;
let _activeAgentSessions: UpDownCounter;
let _llmTokensTotal: Counter;
let _llmApiDuration: Histogram;
let _toolExecutionsTotal: Counter;
let _toolExecutionDuration: Histogram;
let _activeToolExecutions: UpDownCounter;
let _leadsCreatedTotal: Counter;
let _dealsCreatedTotal: Counter;
let _dealValue: Histogram;
let _webhookEventsTotal: Counter;
let _webhookProcessingDuration: Histogram;
let _emailVerificationGateBlocksTotal: Counter | undefined;
let _databaseQueriesTotal: Counter;
let _databaseQueryDuration: Histogram;
let _cacheHitsTotal: Counter;
let _cacheMissesTotal: Counter;
let _cacheOperationDuration: Histogram;
let _emailMailboxSyncTotal: Counter;
let _emailMailboxSyncDuration: Histogram;
let _emailSendTotal: Counter;
let _salesSequenceStateTotal: Counter;
let _salesNextActionsUnassignedTotal: Counter;
let _companySalesInsightTotal: Counter;
let _companySalesInsightDuration: Histogram;
let _companySalesActionTotal: Counter;
let _queueJobExecutionsTotal: Counter;
let _queueJobDuration: Histogram;
let _messageRetentionFailuresTotal: Counter | undefined;
let _workflowLogRetentionFailuresTotal: Counter | undefined;
let _forecastSnapshotRetentionFailuresTotal: Counter | undefined;
let _auditLogRetentionFailuresTotal: Counter | undefined;
let _supportNotificationTerminalFailuresTotal: Counter | undefined;

const monitoredQueues = ['agent_messages', 'analytics'] as const;
type MonitoredQueue = (typeof monitoredQueues)[number];
const queueStates = ['waiting', 'active', 'completed', 'failed', 'delayed', 'paused'] as const;
type MonitoredQueueState = (typeof queueStates)[number];
interface QueueMetricsSnapshot {
  counts: Record<MonitoredQueueState, number>;
  healthy: boolean;
  refreshedAtMs: number;
}
const queueMetricsSnapshots: Record<MonitoredQueue, QueueMetricsSnapshot> = {
  agent_messages: { counts: { waiting: 0, active: 0, completed: 0, failed: 0, delayed: 0, paused: 0 }, healthy: false, refreshedAtMs: 0 },
  analytics: { counts: { waiting: 0, active: 0, completed: 0, failed: 0, delayed: 0, paused: 0 }, healthy: false, refreshedAtMs: 0 },
};

const outboxStatuses = ['QUEUED', 'PROCESSING', 'RETRY', 'COMPLETED', 'DEAD_LETTER'] as const;
type TemporalOutboxStatus = (typeof outboxStatuses)[number];
let temporalOutboxSnapshot: { counts: Record<TemporalOutboxStatus, number>; oldestPendingAgeSeconds: number; refreshedAtMs: number } = {
  counts: { QUEUED: 0, PROCESSING: 0, RETRY: 0, COMPLETED: 0, DEAD_LETTER: 0 },
  oldestPendingAgeSeconds: 0,
  refreshedAtMs: 0,
};

/**
 * Initialize all business metrics
 *
 * Call this after initializeMetrics() in main.ts
 */
export function initializeBusinessMetrics(): void {
  meter = getMeter('flowforge-business', '1.0.0');

  meter.createObservableGauge('bullmq_queue_jobs', {
    description: 'BullMQ job count by fixed queue and state; contains no job or tenant identifiers',
    unit: '1',
  }).addCallback((result) => {
    for (const queue of monitoredQueues) {
      for (const state of queueStates) {
        result.observe(queueMetricsSnapshots[queue].counts[state], { queue, state });
      }
    }
  });
  meter.createObservableGauge('bullmq_queue_scrape_success', {
    description: 'Whether the latest BullMQ state query succeeded; this also probes the queue Redis path',
    unit: '1',
  }).addCallback((result) => {
    for (const queue of monitoredQueues) result.observe(queueMetricsSnapshots[queue].healthy ? 1 : 0, { queue });
  });
  meter.createObservableGauge('bullmq_queue_snapshot_age_seconds', {
    description: 'Age of the last BullMQ queue state refresh',
    unit: 's',
  }).addCallback((result) => {
    for (const queue of monitoredQueues) {
      const refreshedAtMs = queueMetricsSnapshots[queue].refreshedAtMs;
      if (refreshedAtMs > 0) result.observe(Math.max(0, (Date.now() - refreshedAtMs) / 1000), { queue });
    }
  });

  meter.createObservableGauge('temporal_outbox_commands', {
    description: 'Temporal outbox command count by persisted state; contains no tenant labels',
    unit: '1',
  }).addCallback((result) => {
    for (const status of outboxStatuses) result.observe(temporalOutboxSnapshot.counts[status], { status });
  });
  meter.createObservableGauge('temporal_outbox_oldest_pending_age_seconds', {
    description: 'Age of the oldest queued, retrying, or leased Temporal command',
    unit: 's',
  }).addCallback((result) => result.observe(temporalOutboxSnapshot.oldestPendingAgeSeconds));
  meter.createObservableGauge('temporal_outbox_snapshot_age_seconds', {
    description: 'Age of the last successful Temporal outbox metrics refresh',
    unit: 's',
  }).addCallback((result) => {
    if (temporalOutboxSnapshot.refreshedAtMs > 0) {
      result.observe(Math.max(0, (Date.now() - temporalOutboxSnapshot.refreshedAtMs) / 1000));
    }
  });

  // ============================================================================
  // Workflow Metrics
  // ============================================================================

  _workflowExecutionsTotal = meter.createCounter('workflow_executions_total', {
    description: 'Total number of workflow executions',
    unit: '1',
  });

  _workflowExecutionDuration = meter.createHistogram('workflow_execution_duration_seconds', {
    description: 'Workflow execution duration in seconds',
    unit: 's',
  });

  _activeWorkflowExecutions = meter.createUpDownCounter('active_workflow_executions', {
    description: 'Number of currently executing workflows',
    unit: '1',
  });

  _workflowNodesExecuted = meter.createCounter('workflow_nodes_executed_total', {
    description: 'Total number of workflow nodes executed',
    unit: '1',
  });

  // ============================================================================
  // Agent Metrics
  // ============================================================================

  _agentMessagesTotal = meter.createCounter('agent_messages_total', {
    description: 'Total number of agent messages processed',
    unit: '1',
  });

  _agentMessageDuration = meter.createHistogram('agent_message_duration_seconds', {
    description: 'Agent message processing duration in seconds',
    unit: 's',
  });

  _activeAgentSessions = meter.createUpDownCounter('active_agent_sessions', {
    description: 'Number of active agent sessions',
    unit: '1',
  });

  _llmTokensTotal = meter.createCounter('llm_tokens_total', {
    description: 'Total LLM tokens consumed',
    unit: '1',
  });

  _llmApiDuration = meter.createHistogram('llm_api_duration_seconds', {
    description: 'LLM API call duration in seconds',
    unit: 's',
  });

  // ============================================================================
  // Tool Metrics
  // ============================================================================

  _toolExecutionsTotal = meter.createCounter('tool_executions_total', {
    description: 'Total number of tool executions',
    unit: '1',
  });

  _toolExecutionDuration = meter.createHistogram('tool_execution_duration_seconds', {
    description: 'Tool execution duration in seconds',
    unit: 's',
  });

  _activeToolExecutions = meter.createUpDownCounter('active_tool_executions', {
    description: 'Number of currently executing tools',
    unit: '1',
  });

  // ============================================================================
  // CRM Metrics
  // ============================================================================

  _leadsCreatedTotal = meter.createCounter('leads_created_total', {
    description: 'Total number of leads created',
    unit: '1',
  });

  _dealsCreatedTotal = meter.createCounter('deals_created_total', {
    description: 'Total number of deals created',
    unit: '1',
  });

  _dealValue = meter.createHistogram('deal_value_cents', {
    description: 'Deal value in cents',
    unit: 'cents',
  });

  // ============================================================================
  // Integration Metrics
  // ============================================================================

  _webhookEventsTotal = meter.createCounter('webhook_events_total', {
    description: 'Total number of webhook events received',
    unit: '1',
  });

  _webhookProcessingDuration = meter.createHistogram('webhook_processing_duration_seconds', {
    description: 'Webhook processing duration in seconds',
    unit: 's',
  });

  _emailVerificationGateBlocksTotal = meter.createCounter('email_verification_gate_blocks_total', {
    description: 'Authentication requests denied because required email verification is incomplete; no user identifiers are recorded',
    unit: '1',
  });

  // ============================================================================
  // Database Metrics
  // ============================================================================

  _databaseQueriesTotal = meter.createCounter('database_queries_total', {
    description: 'Total number of database queries',
    unit: '1',
  });

  _databaseQueryDuration = meter.createHistogram('database_query_duration_seconds', {
    description: 'Database query duration in seconds',
    unit: 's',
  });

  // ============================================================================
  // Cache Metrics
  // ============================================================================

  _cacheHitsTotal = meter.createCounter('cache_hits_total', {
    description: 'Total number of cache hits',
    unit: '1',
  });

  _cacheMissesTotal = meter.createCounter('cache_misses_total', {
    description: 'Total number of cache misses',
    unit: '1',
  });

  _cacheOperationDuration = meter.createHistogram('cache_operation_duration_seconds', {
    description: 'Cache operation duration in seconds',
    unit: 's',
  });

  _emailMailboxSyncTotal = meter.createCounter('email_mailbox_sync_total', { description: 'Email mailbox sync attempts by provider and result', unit: '1' });
  _emailMailboxSyncDuration = meter.createHistogram('email_mailbox_sync_duration_seconds', { description: 'Email mailbox synchronization duration', unit: 's' });
  _emailSendTotal = meter.createCounter('email_send_total', { description: 'Email send attempts by provider and result', unit: '1' });
  _salesSequenceStateTotal = meter.createCounter('sales_sequence_state_total', { description: 'Sales sequence state transitions', unit: '1' });
  _salesNextActionsUnassignedTotal = meter.createCounter('sales_next_actions_unassigned_total', { description: 'Unassigned next actions returned to sellers and managers', unit: '1' });
  _companySalesInsightTotal = meter.createCounter('company_sales_insight_total', { description: 'Company sales insight generation results', unit: '1' });
  _companySalesInsightDuration = meter.createHistogram('company_sales_insight_duration_seconds', { description: 'Company sales insight generation duration', unit: 's' });
  _companySalesActionTotal = meter.createCounter('company_sales_action_total', { description: 'Confirmed company sales action outcomes', unit: '1' });
  _queueJobExecutionsTotal = meter.createCounter('bullmq_job_executions_total', { description: 'BullMQ job attempts by fixed queue and outcome', unit: '1' });
  _queueJobDuration = meter.createHistogram('bullmq_job_duration_seconds', { description: 'BullMQ job attempt duration by fixed queue and outcome', unit: 's' });
  _messageRetentionFailuresTotal = meter.createCounter('message_retention_failures_total', {
    description: 'Failed message retention job runs; contains no tenant or message identifiers',
    unit: '1',
  });
  _workflowLogRetentionFailuresTotal = meter.createCounter('workflow_log_retention_failures_total', {
    description: 'Failed workflow log retention job runs; contains no tenant or workflow identifiers',
    unit: '1',
  });
  _forecastSnapshotRetentionFailuresTotal = meter.createCounter('forecast_snapshot_retention_failures_total', {
    description: 'Failed forecast snapshot retention job runs; contains no tenant or snapshot identifiers',
    unit: '1',
  });
  _auditLogRetentionFailuresTotal = meter.createCounter('audit_log_retention_failures_total', {
    description: 'Failed audit log retention job runs; contains no tenant or log identifiers',
    unit: '1',
  });
  _supportNotificationTerminalFailuresTotal = meter.createCounter('support_notification_terminal_failures_total', {
    description: 'Support notifications blocked or exhausted; reason is a fixed low-cardinality value with no case or requester identifiers',
    unit: '1',
  });

  logger.info('[Metrics] Business metrics initialized');
}

/** Record a failed message retention run without tenant, message, or error labels. */
export function recordMessageRetentionFailure(): void {
  _messageRetentionFailuresTotal?.add(1);
}

/** Record a failed workflow log retention run without tenant, workflow, or error labels. */
export function recordWorkflowLogRetentionFailure(): void {
  _workflowLogRetentionFailuresTotal?.add(1);
}

/** Record a failed forecast snapshot retention run without tenant or snapshot labels. */
export function recordForecastSnapshotRetentionFailure(): void {
  _forecastSnapshotRetentionFailuresTotal?.add(1);
}

/** Record a failed audit log retention run without tenant or audit event labels. */
export function recordAuditLogRetentionFailure(): void {
  _auditLogRetentionFailuresTotal?.add(1);
}

/** Record a blocked or exhausted support notification using only a fixed reason label. */
export function recordSupportNotificationTerminalFailure(
  reason: 'recipient_unconfigured' | 'email_provider_unconfigured' | 'retry_policy_unavailable' | 'retry_policy_invalid' | 'retries_exhausted',
): void {
  _supportNotificationTerminalFailuresTotal?.add(1, { reason });
}

export function updateTemporalOutboxSnapshot(snapshot: {
  counts: Partial<Record<TemporalOutboxStatus, number>>;
  oldestPendingAgeSeconds: number;
}): void {
  temporalOutboxSnapshot = {
    counts: {
      QUEUED: Math.max(0, snapshot.counts.QUEUED ?? 0),
      PROCESSING: Math.max(0, snapshot.counts.PROCESSING ?? 0),
      RETRY: Math.max(0, snapshot.counts.RETRY ?? 0),
      COMPLETED: Math.max(0, snapshot.counts.COMPLETED ?? 0),
      DEAD_LETTER: Math.max(0, snapshot.counts.DEAD_LETTER ?? 0),
    },
    oldestPendingAgeSeconds: Math.max(0, snapshot.oldestPendingAgeSeconds),
    refreshedAtMs: Date.now(),
  };
}

export function updateBullMqQueueSnapshot(
  queue: MonitoredQueue,
  snapshot: { counts?: Partial<Record<MonitoredQueueState, number>>; healthy: boolean },
): void {
  const current = queueMetricsSnapshots[queue];
  const counts = snapshot.counts ?? current.counts;
  queueMetricsSnapshots[queue] = {
    counts: {
      waiting: Math.max(0, counts.waiting ?? 0),
      active: Math.max(0, counts.active ?? 0),
      completed: Math.max(0, counts.completed ?? 0),
      failed: Math.max(0, counts.failed ?? 0),
      delayed: Math.max(0, counts.delayed ?? 0),
      paused: Math.max(0, counts.paused ?? 0),
    },
    healthy: snapshot.healthy,
    refreshedAtMs: snapshot.healthy ? Date.now() : current.refreshedAtMs,
  };
}

export function recordBullMqJobExecution(
  queue: MonitoredQueue,
  status: 'success' | 'error',
  durationMs: number,
): void {
  const attributes = { queue, status };
  _queueJobExecutionsTotal?.add(1, attributes);
  _queueJobDuration?.record(Math.max(0, durationMs) / 1000, attributes);
}

// ============================================================================
// Exported Metrics (proxies to internal instances)
// ============================================================================

export const workflowExecutionsTotal: Counter = {
  add: (value, attributes) => _workflowExecutionsTotal?.add(value, attributes),
} as Counter;

export const workflowExecutionDuration: Histogram = {
  record: (value, attributes) => _workflowExecutionDuration?.record(value, attributes),
} as Histogram;

export const activeWorkflowExecutions: UpDownCounter = {
  add: (value, attributes) => _activeWorkflowExecutions?.add(value, attributes),
} as UpDownCounter;

export const workflowNodesExecuted: Counter = {
  add: (value, attributes) => _workflowNodesExecuted?.add(value, attributes),
} as Counter;

export const agentMessagesTotal: Counter = {
  add: (value, attributes) => _agentMessagesTotal?.add(value, attributes),
} as Counter;

export const agentMessageDuration: Histogram = {
  record: (value, attributes) => _agentMessageDuration?.record(value, attributes),
} as Histogram;

export const activeAgentSessions: UpDownCounter = {
  add: (value, attributes) => _activeAgentSessions?.add(value, attributes),
} as UpDownCounter;

export const llmTokensTotal: Counter = {
  add: (value, attributes) => _llmTokensTotal?.add(value, attributes),
} as Counter;

export const llmApiDuration: Histogram = {
  record: (value, attributes) => _llmApiDuration?.record(value, attributes),
} as Histogram;

export const toolExecutionsTotal: Counter = {
  add: (value, attributes) => _toolExecutionsTotal?.add(value, attributes),
} as Counter;

export const toolExecutionDuration: Histogram = {
  record: (value, attributes) => _toolExecutionDuration?.record(value, attributes),
} as Histogram;

export const activeToolExecutions: UpDownCounter = {
  add: (value, attributes) => _activeToolExecutions?.add(value, attributes),
} as UpDownCounter;

export const leadsCreatedTotal: Counter = {
  add: (value, attributes) => _leadsCreatedTotal?.add(value, attributes),
} as Counter;

export const dealsCreatedTotal: Counter = {
  add: (value, attributes) => _dealsCreatedTotal?.add(value, attributes),
} as Counter;

export const dealValue: Histogram = {
  record: (value, attributes) => _dealValue?.record(value, attributes),
} as Histogram;

export const webhookEventsTotal: Counter = {
  add: (value, attributes) => _webhookEventsTotal?.add(value, attributes),
} as Counter;

export const webhookProcessingDuration: Histogram = {
  record: (value, attributes) => _webhookProcessingDuration?.record(value, attributes),
} as Histogram;

export type EmailVerificationGateSource = 'credentials_login' | 'local_strategy' | 'refresh_token' | 'jwt' | 'trpc';

export function recordEmailVerificationGateBlock(source: EmailVerificationGateSource): void {
  _emailVerificationGateBlocksTotal?.add(1, { source });
}

export const databaseQueriesTotal: Counter = {
  add: (value, attributes) => _databaseQueriesTotal?.add(value, attributes),
} as Counter;

export const databaseQueryDuration: Histogram = {
  record: (value, attributes) => _databaseQueryDuration?.record(value, attributes),
} as Histogram;

export const cacheHitsTotal: Counter = {
  add: (value, attributes) => _cacheHitsTotal?.add(value, attributes),
} as Counter;

export const cacheMissesTotal: Counter = {
  add: (value, attributes) => _cacheMissesTotal?.add(value, attributes),
} as Counter;

export const cacheOperationDuration: Histogram = {
  record: (value, attributes) => _cacheOperationDuration?.record(value, attributes),
} as Histogram;

export const emailMailboxSyncTotal: Counter = { add: (value, attributes) => _emailMailboxSyncTotal?.add(value, attributes) } as Counter;
export const emailMailboxSyncDuration: Histogram = { record: (value, attributes) => _emailMailboxSyncDuration?.record(value, attributes) } as Histogram;
export const emailSendTotal: Counter = { add: (value, attributes) => _emailSendTotal?.add(value, attributes) } as Counter;
export const salesSequenceStateTotal: Counter = { add: (value, attributes) => _salesSequenceStateTotal?.add(value, attributes) } as Counter;
export const salesNextActionsUnassignedTotal: Counter = { add: (value, attributes) => _salesNextActionsUnassignedTotal?.add(value, attributes) } as Counter;
export const companySalesInsightTotal: Counter = { add: (value, attributes) => _companySalesInsightTotal?.add(value, attributes) } as Counter;
export const companySalesInsightDuration: Histogram = { record: (value, attributes) => _companySalesInsightDuration?.record(value, attributes) } as Histogram;
export const companySalesActionTotal: Counter = { add: (value, attributes) => _companySalesActionTotal?.add(value, attributes) } as Counter;

// ============================================================================
// Helper Functions
// ============================================================================

/**
 * Record workflow execution duration
 */
export function recordWorkflowDuration(
  durationMs: number,
  attributes: {
    workflow_id?: string;
    status: 'success' | 'error' | 'timeout';
    workflow_type?: string;
    tenant_id?: string;
  },
): void {
  const durationSeconds = durationMs / 1000;
  workflowExecutionDuration.record(durationSeconds, attributes);
}

/**
 * Record agent message processing duration
 */
export function recordAgentMessageDuration(
  durationMs: number,
  attributes: {
    agent_type: string;
    status: 'success' | 'error';
    tenant_id?: string;
  },
): void {
  const durationSeconds = durationMs / 1000;
  agentMessageDuration.record(durationSeconds, attributes);
}

/**
 * Record LLM API call duration
 */
export function recordLlmApiDuration(
  durationMs: number,
  attributes: {
    provider: string;
    model: string;
    status: 'success' | 'error' | 'timeout';
  },
): void {
  const durationSeconds = durationMs / 1000;
  llmApiDuration.record(durationSeconds, attributes);
}

/**
 * Record tool execution duration
 */
export function recordToolExecutionDuration(
  durationMs: number,
  attributes: {
    tool_name: string;
    status: 'success' | 'error' | 'timeout';
    tenant_id?: string;
  },
): void {
  const durationSeconds = durationMs / 1000;
  toolExecutionDuration.record(durationSeconds, attributes);
}

/**
 * Record deal value
 */
export function recordDealValue(
  valueInCents: number,
  attributes: {
    pipeline: string;
    stage: string;
    currency: string;
    tenant_id?: string;
  },
): void {
  dealValue.record(valueInCents, attributes);
}

/**
 * Record webhook processing duration
 */
export function recordWebhookProcessingDuration(
  durationMs: number,
  attributes: {
    source: string;
    status: 'success' | 'error';
  },
): void {
  const durationSeconds = durationMs / 1000;
  webhookProcessingDuration.record(durationSeconds, attributes);
}

/**
 * Record database query duration
 */
export function recordDatabaseQueryDuration(
  durationMs: number,
  attributes: {
    operation: 'select' | 'insert' | 'update' | 'delete' | 'other';
    model: string;
  },
): void {
  const durationSeconds = durationMs / 1000;
  databaseQueryDuration.record(durationSeconds, attributes);
}

/**
 * Record cache operation duration
 */
export function recordCacheOperationDuration(
  durationMs: number,
  attributes: {
    operation: 'get' | 'set' | 'del';
    cache_type: string;
    hit?: 'true' | 'false';
  },
): void {
  const durationSeconds = durationMs / 1000;
  cacheOperationDuration.record(durationSeconds, attributes);
}
