import { proxyActivities, sleep } from '@temporalio/workflow';
import type * as activities from '../activities';

const {
  sendEmail,
  sendNotification,
  createTask,
  executeWebhook,
  executeCrmAction,
} = proxyActivities<typeof activities>({
  startToCloseTimeout: '1 minute',
  retry: {
    maximumAttempts: 3,
  },
});

export interface DslNode {
  id: string;
  type: string;
  name?: string;
  config?: Record<string, any>;
  data?: Record<string, any>;
}

export interface DslEdge {
  id: string;
  source: string;
  target: string;
  condition?: {
    field?: string;
    operator?: string;
    value?: any;
    expression?: string;
  };
}

export interface DynamicDslWorkflowInput {
  executionId: string;
  workflowId: string;
  tenantId: string;
  definition: {
    nodes: DslNode[];
    edges: DslEdge[];
  };
  input?: Record<string, any>;
}

export interface DynamicDslWorkflowOutput {
  executionId: string;
  status: 'COMPLETED' | 'FAILED';
  executedNodes: string[];
  output: Record<string, any>;
  error?: string;
}

export async function dynamicDslWorkflow(
  input: DynamicDslWorkflowInput,
): Promise<DynamicDslWorkflowOutput> {
  const { executionId, tenantId, definition } = input;
  const nodes = definition?.nodes || [];
  const edges = definition?.edges || [];

  const nodeMap = new Map<string, DslNode>();
  for (const node of nodes) {
    nodeMap.set(node.id, node);
  }

  // Find entry trigger node or start node
  const startNode =
    nodes.find((n) => n.type === 'TRIGGER' || n.type === 'START') || nodes[0];

  if (!startNode) {
    return {
      executionId,
      status: 'FAILED',
      executedNodes: [],
      output: {},
      error: 'No nodes in workflow definition',
    };
  }

  const executedNodes: string[] = [];
  let currentNode: DslNode | undefined = startNode;
  const runtimeContext: Record<string, any> = {
    ...(input.input || {}),
  };

  while (currentNode) {
    executedNodes.push(currentNode.id);
    const nodeConfig = currentNode.config || currentNode.data || {};

    try {
      switch (currentNode.type) {
        case 'DELAY':
        case 'TIMER_INTERMEDIATE': {
          const duration = Number(nodeConfig.duration || 1);
          const unit = String(nodeConfig.unit || 'SECONDS').toUpperCase();
          const multipliers: Record<string, number> = {
            SECONDS: 1000,
            MINUTES: 60 * 1000,
            HOURS: 60 * 60 * 1000,
            DAYS: 24 * 60 * 60 * 1000,
          };
          const delayMs = duration * (multipliers[unit] || 1000);
          await sleep(delayMs);
          break;
        }

        case 'EMAIL': {
          if (nodeConfig.to && nodeConfig.subject) {
            await sendEmail(
              {
                to: nodeConfig.to,
                subject: nodeConfig.subject,
                body: nodeConfig.body || nodeConfig.content,
              },
              tenantId,
            );
          }
          break;
        }

        case 'NOTIFICATION': {
          if (nodeConfig.message) {
            await sendNotification(
              {
                recipients: nodeConfig.userId ? [nodeConfig.userId] : nodeConfig.recipients,
                title: nodeConfig.title || 'Workflow Notification',
                message: nodeConfig.message,
                type: nodeConfig.type || 'INFO',
              },
              tenantId,
            );
          }
          break;
        }

        case 'WEBHOOK': {
          if (nodeConfig.url) {
            await executeWebhook({
              url: nodeConfig.url,
              method: nodeConfig.method || 'POST',
              headers: nodeConfig.headers,
              body: nodeConfig.body || runtimeContext,
            });
          }
          break;
        }

        case 'ACTION':
        case 'CRM_ACTION': {
          if (nodeConfig.actionType) {
            await executeCrmAction({
              actionType: nodeConfig.actionType,
              payload: nodeConfig.payload || runtimeContext,
              tenantId,
            });
          }
          break;
        }

        case 'USER_TASK': {
          if (nodeConfig.title) {
            await createTask(
              {
                title: nodeConfig.title,
                description: nodeConfig.description,
                assignee: nodeConfig.assignee || nodeConfig.assignedTo,
                dueDate: nodeConfig.dueDate ? String(nodeConfig.dueDate) : undefined,
              },
              tenantId,
            );
          }
          break;
        }

        case 'END':
        case 'TERMINATE_END': {
          return {
            executionId,
            status: 'COMPLETED',
            executedNodes,
            output: runtimeContext,
          };
        }
      }
    } catch (nodeError: any) {
      return {
        executionId,
        status: 'FAILED',
        executedNodes,
        output: runtimeContext,
        error: `Error executing node ${currentNode.id} (${currentNode.type}): ${nodeError?.message || nodeError}`,
      };
    }

    // Find outgoing edges
    const outgoingEdges = edges.filter((e) => e.source === currentNode?.id);
    if (outgoingEdges.length === 0) {
      break;
    }

    // Advance to next node
    const nextEdge = outgoingEdges[0];
    currentNode = nodeMap.get(nextEdge.target);
  }

  return {
    executionId,
    status: 'COMPLETED',
    executedNodes,
    output: runtimeContext,
  };
}
