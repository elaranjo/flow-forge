import type { WorkflowNode, WorkflowEdge } from './types';
import type { WorkflowDefinition } from '@flowforge/api/modules/workflows/workflow-dsl.schema';

const ACTION_TYPES = new Set([
  'createLead',
  'updateLead',
  'createDeal',
  'updateDeal',
  'createTask',
  'slack',
  'whatsappMessage',
  'telegramMessage',
  'googleCalendar',
  'instagramMessage',
  'aiDecision',
  'aiWriter',
  'aiDataExtractor',
  'knowledgeBase',
]);

const EMAIL_TYPES = new Set(['sendEmail', 'platformEmail']);

function mapActionType(type: string): 'CREATE_TASK' | 'UPDATE_LEAD' | 'UPDATE_DEAL' | 'SEND_WEBHOOK' | 'CUSTOM' {
  switch (type) {
    case 'createLead':
    case 'updateLead':
      return 'UPDATE_LEAD';
    case 'createDeal':
    case 'updateDeal':
      return 'UPDATE_DEAL';
    case 'createTask':
      return 'CREATE_TASK';
    case 'webhook':
      return 'SEND_WEBHOOK';
    default:
      return 'CUSTOM';
  }
}

function buildNodeConfig(type: string, config: Record<string, any>): Record<string, any> {
  switch (type) {
    case 'trigger':
      return {
        triggerType: 'MANUAL',
        ...config,
      };
    case 'ifElse':
    case 'switch':
      return {
        conditions: [
          {
            field: 'value',
            operator: 'equals',
            value: config.condition || config.expression || '',
          },
        ],
        logic: 'AND',
      };
    case 'delay':
    case 'waitForEvent':
      return {
        delayType: 'FIXED',
        duration: 0,
        unit: 'SECONDS',
        ...config,
      };
    case 'webhook':
      return {
        url: config.url || 'https://example.com',
        method: config.method || 'POST',
        ...config,
      };
    case 'sendEmail':
    case 'platformEmail':
      return {
        to: config.to || 'user@example.com',
        subject: config.subject || '',
        body: config.body || '',
        ...config,
      };
    case 'sendNotification':
      return {
        notificationType: 'IN_APP',
        recipientType: 'USER',
        message: config.message || '',
        ...config,
      };
    default:
      return { ...config };
  }
}

export function serializeToDsl(nodes: WorkflowNode[], edges: WorkflowEdge[]): WorkflowDefinition {
  const dslNodes = nodes
    .filter((node) => node && node.data && node.data.type)
    .map((node) => {
      const type = node.data.type;
      const config = buildNodeConfig(type, node.data.config || {});

      let dslType: string;
      if (type === 'trigger') dslType = 'TRIGGER';
      else if (type === 'end') dslType = 'END';
      else if (type === 'ifElse' || type === 'switch') dslType = 'CONDITION';
      else if (type === 'delay' || type === 'waitForEvent') dslType = 'DELAY';
      else if (type === 'webhook') dslType = 'WEBHOOK';
      else if (EMAIL_TYPES.has(type)) dslType = 'EMAIL';
      else if (type === 'sendNotification') dslType = 'NOTIFICATION';
      else if (ACTION_TYPES.has(type)) dslType = 'ACTION';
      else dslType = 'ACTION';

      const base: Record<string, any> = {
        id: node.id,
        type: dslType,
        name: node.data.label || node.data.type,
        description: node.data.description,
        position: node.position || { x: 0, y: 0 },
      };

      if (dslType === 'ACTION') {
        base.config = { actionType: mapActionType(type), ...config };
      } else {
        base.config = config;
      }

      return base;
    });

  const dslEdges = edges
    .filter((edge) => edge && edge.source && edge.target)
    .map((edge) => ({
      id: edge.id,
      source: edge.source,
      target: edge.target,
      sourceHandle: edge.sourceHandle ?? null,
      targetHandle: edge.targetHandle ?? null,
      label: typeof edge.label === 'string' ? edge.label : undefined,
      condition: edge.data?.condition as string | undefined,
    }));

  return {
    nodes: dslNodes as WorkflowDefinition['nodes'],
    edges: dslEdges,
    config: {
      retryPolicy: {
        maxAttempts: 3,
        backoff: 'EXPONENTIAL',
        initialInterval: 1000,
      },
      errorHandling: 'STOP',
    },
  };
}
