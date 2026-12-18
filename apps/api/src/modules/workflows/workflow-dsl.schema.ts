import { z } from 'zod';

// Node Types - Expanded to match frontend (BPMN compliant)
export const WorkflowNodeTypeEnum = z.enum([
  // Core workflow types
  'TRIGGER',
  'ACTION',
  'CONDITION',
  'DELAY',
  'WEBHOOK',
  'EMAIL',
  'NOTIFICATION',
  'PLUGIN',

  // End events (BPMN)
  'END',
  'ERROR_END',
  'TERMINATE_END',

  // Task types
  'USER_TASK',
  'SCRIPT_TASK',
  'BUSINESS_RULE_TASK',
  'MANUAL_TASK',
  'RECEIVE_TASK',

  // Gateway types
  'EXCLUSIVE_GATEWAY',
  'PARALLEL_GATEWAY',
  'INCLUSIVE_GATEWAY',
  'EVENT_BASED_GATEWAY',

  // Intermediate events
  'TIMER_INTERMEDIATE',
  'MESSAGE_INTERMEDIATE',
  'ERROR_INTERMEDIATE',

  // Data and process
  'SUB_PROCESS',
  'DATA_OBJECT',
  'DATA_STORE',
  'ANNOTATION',
]);

export type WorkflowNodeType = z.infer<typeof WorkflowNodeTypeEnum>;

// Base Node Schema
export const BaseNodeSchema = z.object({
  id: z.string(),
  type: WorkflowNodeTypeEnum,
  name: z.string(),
  description: z.string().optional(),
  position: z.object({
    x: z.number(),
    y: z.number(),
  }),
});

// Trigger Node
export const TriggerNodeConfigSchema = z.object({
  triggerType: z.enum(['MANUAL', 'WEBHOOK', 'SCHEDULE', 'EVENT']),
  eventType: z.string().optional(), // e.g., 'lead.created', 'deal.updated'
  schedule: z.string().optional(), // cron expression
  webhookPath: z.string().optional(),
});

export const TriggerNodeSchema = BaseNodeSchema.extend({
  type: z.literal('TRIGGER'),
  config: TriggerNodeConfigSchema,
});

// Action Node
export const ActionNodeConfigSchema = z.object({
  actionType: z.enum(['CREATE_TASK', 'UPDATE_LEAD', 'UPDATE_DEAL', 'SEND_WEBHOOK', 'CUSTOM']),
  entityType: z.enum(['LEAD', 'DEAL', 'TASK', 'COMPANY', 'CONTACT']).optional(),
  fields: z.record(z.string(), z.any()).optional(), // Dynamic fields based on action
  customScript: z.string().optional(), // For custom actions
});

export const ActionNodeSchema = BaseNodeSchema.extend({
  type: z.literal('ACTION'),
  config: ActionNodeConfigSchema,
});

// Condition Node
export const ConditionNodeConfigSchema = z.object({
  conditions: z.array(
    z.object({
      field: z.string(),
      operator: z.enum(['equals', 'notEquals', 'contains', 'greaterThan', 'lessThan', 'in', 'notIn']),
      value: z.any(),
    })
  ),
  logic: z.enum(['AND', 'OR']).default('AND'),
});

export const ConditionNodeSchema = BaseNodeSchema.extend({
  type: z.literal('CONDITION'),
  config: ConditionNodeConfigSchema,
});

// Delay Node
export const DelayNodeConfigSchema = z.object({
  delayType: z.enum(['FIXED', 'UNTIL']),
  duration: z.number().optional(), // milliseconds
  unit: z.enum(['SECONDS', 'MINUTES', 'HOURS', 'DAYS']).optional(),
  until: z.string().optional(), // ISO date string
});

export const DelayNodeSchema = BaseNodeSchema.extend({
  type: z.literal('DELAY'),
  config: DelayNodeConfigSchema,
});

// Webhook Node
export const WebhookNodeConfigSchema = z.object({
  url: z.string().url(),
  method: z.enum(['GET', 'POST', 'PUT', 'PATCH', 'DELETE']),
  headers: z.record(z.string(), z.string()).optional(),
  body: z.record(z.string(), z.any()).optional(),
  timeout: z.number().optional(), // milliseconds
});

export const WebhookNodeSchema = BaseNodeSchema.extend({
  type: z.literal('WEBHOOK'),
  config: WebhookNodeConfigSchema,
});

// Email Node
export const EmailNodeConfigSchema = z.object({
  to: z.string().email().or(z.array(z.string().email())),
  cc: z.string().email().or(z.array(z.string().email())).optional(),
  bcc: z.string().email().or(z.array(z.string().email())).optional(),
  subject: z.string(),
  body: z.string(),
  templateId: z.string().optional(),
  variables: z.record(z.string(), z.any()).optional(),
});

export const EmailNodeSchema = BaseNodeSchema.extend({
  type: z.literal('EMAIL'),
  config: EmailNodeConfigSchema,
});

// Notification Node
export const NotificationNodeConfigSchema = z.object({
  notificationType: z.enum(['IN_APP', 'PUSH', 'SMS']),
  recipientType: z.enum(['USER', 'ROLE', 'CUSTOM']),
  recipientId: z.string().optional(),
  role: z.string().optional(),
  message: z.string(),
  title: z.string().optional(),
  metadata: z.record(z.string(), z.any()).optional(),
});

export const NotificationNodeSchema = BaseNodeSchema.extend({
  type: z.literal('NOTIFICATION'),
  config: NotificationNodeConfigSchema,
});

// Generic Node Schema (for types without specific config requirements)
const GenericNodeConfigSchema = z.record(z.string(), z.any()).optional();

// End Event Nodes
export const EndNodeSchema = BaseNodeSchema.extend({
  type: z.literal('END'),
  config: GenericNodeConfigSchema,
});

export const ErrorEndNodeSchema = BaseNodeSchema.extend({
  type: z.literal('ERROR_END'),
  config: GenericNodeConfigSchema,
});

export const TerminateEndNodeSchema = BaseNodeSchema.extend({
  type: z.literal('TERMINATE_END'),
  config: GenericNodeConfigSchema,
});

export const UserTaskNodeSchema = BaseNodeSchema.extend({
  type: z.literal('USER_TASK'),
  config: GenericNodeConfigSchema,
});

export const ScriptTaskNodeSchema = BaseNodeSchema.extend({
  type: z.literal('SCRIPT_TASK'),
  config: GenericNodeConfigSchema,
});

export const BusinessRuleTaskNodeSchema = BaseNodeSchema.extend({
  type: z.literal('BUSINESS_RULE_TASK'),
  config: GenericNodeConfigSchema,
});

export const ManualTaskNodeSchema = BaseNodeSchema.extend({
  type: z.literal('MANUAL_TASK'),
  config: GenericNodeConfigSchema,
});

export const ReceiveTaskNodeSchema = BaseNodeSchema.extend({
  type: z.literal('RECEIVE_TASK'),
  config: GenericNodeConfigSchema,
});

export const ExclusiveGatewayNodeSchema = BaseNodeSchema.extend({
  type: z.literal('EXCLUSIVE_GATEWAY'),
  config: GenericNodeConfigSchema,
});

export const ParallelGatewayNodeSchema = BaseNodeSchema.extend({
  type: z.literal('PARALLEL_GATEWAY'),
  config: GenericNodeConfigSchema,
});

export const InclusiveGatewayNodeSchema = BaseNodeSchema.extend({
  type: z.literal('INCLUSIVE_GATEWAY'),
  config: GenericNodeConfigSchema,
});

export const EventBasedGatewayNodeSchema = BaseNodeSchema.extend({
  type: z.literal('EVENT_BASED_GATEWAY'),
  config: GenericNodeConfigSchema,
});

export const TimerIntermediateNodeSchema = BaseNodeSchema.extend({
  type: z.literal('TIMER_INTERMEDIATE'),
  config: GenericNodeConfigSchema,
});

export const MessageIntermediateNodeSchema = BaseNodeSchema.extend({
  type: z.literal('MESSAGE_INTERMEDIATE'),
  config: GenericNodeConfigSchema,
});

export const ErrorIntermediateNodeSchema = BaseNodeSchema.extend({
  type: z.literal('ERROR_INTERMEDIATE'),
  config: GenericNodeConfigSchema,
});

export const SubProcessNodeSchema = BaseNodeSchema.extend({
  type: z.literal('SUB_PROCESS'),
  config: GenericNodeConfigSchema,
});

export const DataObjectNodeSchema = BaseNodeSchema.extend({
  type: z.literal('DATA_OBJECT'),
  config: GenericNodeConfigSchema,
});

export const DataStoreNodeSchema = BaseNodeSchema.extend({
  type: z.literal('DATA_STORE'),
  config: GenericNodeConfigSchema,
});

export const AnnotationNodeSchema = BaseNodeSchema.extend({
  type: z.literal('ANNOTATION'),
  config: GenericNodeConfigSchema,
});

// Union of all node types
export const WorkflowNodeSchema = z.discriminatedUnion('type', [
  TriggerNodeSchema,
  ActionNodeSchema,
  ConditionNodeSchema,
  DelayNodeSchema,
  WebhookNodeSchema,
  EmailNodeSchema,
  NotificationNodeSchema,
  EndNodeSchema,
  ErrorEndNodeSchema,
  TerminateEndNodeSchema,
  UserTaskNodeSchema,
  ScriptTaskNodeSchema,
  BusinessRuleTaskNodeSchema,
  ManualTaskNodeSchema,
  ReceiveTaskNodeSchema,
  ExclusiveGatewayNodeSchema,
  ParallelGatewayNodeSchema,
  InclusiveGatewayNodeSchema,
  EventBasedGatewayNodeSchema,
  TimerIntermediateNodeSchema,
  MessageIntermediateNodeSchema,
  ErrorIntermediateNodeSchema,
  SubProcessNodeSchema,
  DataObjectNodeSchema,
  DataStoreNodeSchema,
  AnnotationNodeSchema,
]);

export type WorkflowNode = z.infer<typeof WorkflowNodeSchema>;

// Edge Schema
export const WorkflowEdgeSchema = z.object({
  id: z.string(),
  source: z.string(), // source node id
  target: z.string(), // target node id
  sourceHandle: z.string().nullable().optional(),
  targetHandle: z.string().nullable().optional(),
  label: z.string().optional(),
  condition: z.string().optional(), // For conditional edges (e.g., 'true', 'false')
});

export type WorkflowEdge = z.infer<typeof WorkflowEdgeSchema>;

// Workflow Definition Schema
export const WorkflowDefinitionSchema = z.object({
  nodes: z.array(WorkflowNodeSchema),
  edges: z.array(WorkflowEdgeSchema),
  config: z.object({
    timeout: z.number().optional(), // Global timeout in milliseconds
    retryPolicy: z.object({
      maxAttempts: z.number().default(3),
      backoff: z.enum(['FIXED', 'EXPONENTIAL']).default('EXPONENTIAL'),
      initialInterval: z.number().default(1000), // milliseconds
    }).optional(),
    errorHandling: z.enum(['STOP', 'CONTINUE', 'RETRY']).default('STOP'),
  }).optional(),
});

export type WorkflowDefinition = z.infer<typeof WorkflowDefinitionSchema>;

// Workflow Input/Output Schemas
export const WorkflowExecutionInputSchema = z.object({
  workflowId: z.string(),
  input: z.record(z.string(), z.any()).optional(),
  context: z.object({
    tenantId: z.string(),
    userId: z.string().optional(),
    entityId: z.string().optional(),
    entityType: z.string().optional(),
  }),
});

export type WorkflowExecutionInput = z.infer<typeof WorkflowExecutionInputSchema>;

export const WorkflowExecutionOutputSchema = z.object({
  success: z.boolean(),
  output: z.record(z.string(), z.any()).optional(),
  error: z.string().optional(),
  errorCode: z.string().optional(),
  executedNodes: z.array(z.string()),
});

export type WorkflowExecutionOutput = z.infer<typeof WorkflowExecutionOutputSchema>;

// Execution Timeline Schemas (Epic 6: Observability)
export const ExecutionTimelineNodeSchema = z.object({
  nodeId: z.string(),
  nodeName: z.string(),
  nodeType: z.string(),
  status: z.string(),
  startedAt: z.date(),
  completedAt: z.date(),
  duration: z.number(),
  input: z.record(z.string(), z.any()).nullable(),
  output: z.record(z.string(), z.any()).nullable(),
  error: z.string().nullable().optional(),
});

export const ExecutionTimelineSchema = z.object({
  executionId: z.string(),
  startedAt: z.date().nullable(),
  completedAt: z.date().nullable(),
  totalDuration: z.number(),
  nodes: z.array(ExecutionTimelineNodeSchema),
  summary: z.object({
    totalNodes: z.number(),
    completedNodes: z.number(),
    failedNodes: z.number(),
    successRate: z.number(),
  }),
});

export type ExecutionTimeline = z.infer<typeof ExecutionTimelineSchema>;
export type ExecutionTimelineNode = z.infer<typeof ExecutionTimelineNodeSchema>;

// Workflow Metrics Schemas (Epic 6: Observability)
export const WorkflowMetricsSchema = z.object({
  workflowId: z.string(),
  period: z.object({
    from: z.date(),
    to: z.date(),
  }),
  executions: z.object({
    total: z.number(),
    completed: z.number(),
    failed: z.number(),
    cancelled: z.number(),
    successRate: z.number(),
  }),
  performance: z.object({
    avgDuration: z.number(),
    minDuration: z.number(),
    maxDuration: z.number(),
    p50Duration: z.number(),
    p95Duration: z.number(),
  }),
  errors: z.object({
    totalErrors: z.number(),
    errorsByNode: z.record(z.string(), z.number()),
    errorsByType: z.record(z.string(), z.number()),
  }),
  topSlowNodes: z.array(
    z.object({
      nodeId: z.string(),
      nodeName: z.string(),
      avgDuration: z.number(),
    })
  ),
});

export type WorkflowMetrics = z.infer<typeof WorkflowMetricsSchema>;
