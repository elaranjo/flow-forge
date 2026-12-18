import { evaluateConditionExpression } from './safe-condition-expression';
import type {
  StepHelpers,
  EmailConfig,
  NotificationConfig,
  TaskConfig,
  WebhookConfig,
} from './types';

interface StepExecutionContext {
  executionId: string;
  workflowId: string;
  tenantId: string;
  userId?: string;
  apiUrl?: string;
  apiKey?: string;
  event?: any;
}

export function createStepHelpers(context: StepExecutionContext): StepHelpers {
  const executedSteps = new Map<string, any>();

  return {
    async run<T>(id: string, fn: () => Promise<T>): Promise<T> {
      if (executedSteps.has(id)) {
        return executedSteps.get(id);
      }

      console.log(`[Step: ${id}] Running...`);
      const startTime = Date.now();

      try {
        const result = await fn();
        const duration = Date.now() - startTime;

        console.log(`[Step: ${id}] Completed in ${duration}ms`);
        executedSteps.set(id, result);

        return result;
      } catch (error) {
        const duration = Date.now() - startTime;
        console.error(`[Step: ${id}] Failed after ${duration}ms:`, error);
        throw error;
      }
    },

    async sendEmail(id: string, config: EmailConfig): Promise<void> {
      return this.run(id, async () => {
        console.log(`[Email: ${id}] Sending to ${config.to}`);
        console.log(`  Subject: ${config.subject}`);

        if (context.apiUrl && context.apiKey) {
          const response = await fetch(`${context.apiUrl}/api/workflows/actions/email`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${context.apiKey}`,
            },
            body: JSON.stringify({
              executionId: context.executionId,
              stepId: id,
              config,
            }),
          });

          if (!response.ok) {
            throw new Error(`Email failed: ${response.statusText}`);
          }
        } else {
          throw new Error(
            'Email step requires apiUrl and apiKey to be configured on the workflow context.'
          );
        }
      });
    },

    async sendNotification(id: string, config: NotificationConfig): Promise<void> {
      return this.run(id, async () => {
        console.log(`[Notification: ${id}] ${config.message}`);
        console.log(`  Channel: ${config.channel || 'default'}`);
        console.log(`  Priority: ${config.priority || 'MEDIUM'}`);

        if (context.apiUrl && context.apiKey) {
          const response = await fetch(`${context.apiUrl}/api/workflows/actions/notification`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${context.apiKey}`,
            },
            body: JSON.stringify({
              executionId: context.executionId,
              stepId: id,
              config,
            }),
          });

          if (!response.ok) {
            throw new Error(`Notification failed: ${response.statusText}`);
          }
        } else {
          throw new Error(
            'Notification step requires apiUrl and apiKey to be configured on the workflow context.'
          );
        }
      });
    },

    async createTask(id: string, config: TaskConfig): Promise<void> {
      return this.run(id, async () => {
        console.log(`[Task: ${id}] Creating task: ${config.title}`);
        console.log(`  Priority: ${config.priority || 'MEDIUM'}`);

        if (context.apiUrl && context.apiKey) {
          const response = await fetch(`${context.apiUrl}/api/workflows/actions/task`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${context.apiKey}`,
            },
            body: JSON.stringify({
              executionId: context.executionId,
              stepId: id,
              config,
              tenantId: context.tenantId,
            }),
          });

          if (!response.ok) {
            throw new Error(`Task creation failed: ${response.statusText}`);
          }
        } else {
          throw new Error(
            'Task step requires apiUrl and apiKey to be configured on the workflow context.'
          );
        }
      });
    },

    async webhook(id: string, config: WebhookConfig): Promise<any> {
      return this.run(id, async () => {
        console.log(`[Webhook: ${id}] ${config.method || 'POST'} ${config.url}`);

        const response = await fetch(config.url, {
          method: config.method || 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...config.headers,
          },
          body: config.body ? JSON.stringify(config.body) : undefined,
          signal: config.timeout
            ? AbortSignal.timeout(config.timeout)
            : undefined,
        });

        if (!response.ok) {
          throw new Error(`Webhook failed: ${response.status} ${response.statusText}`);
        }

        const contentType = response.headers.get('content-type');
        if (contentType?.includes('application/json')) {
          return response.json();
        }

        return response.text();
      });
    },

    async waitFor(duration: string | number): Promise<void> {
      const ms = typeof duration === 'number' ? duration : parseDuration(duration);

      console.log(`[Wait] Waiting for ${formatDuration(ms)}...`);

      return new Promise((resolve) => {
        setTimeout(resolve, ms);
      });
    },

    async condition(expression: string | boolean): Promise<boolean> {
      if (typeof expression === 'boolean') {
        return expression;
      }

      console.log(`[Condition] Evaluating: ${expression}`);

      try {
        const scope = {
          ctx: context.event,
          ...context.event,
        };
        return Boolean(evaluateConditionExpression(expression, scope));
      } catch (cause) {
        const message = cause instanceof Error ? cause.message : String(cause);
        throw new Error(`Invalid condition expression: ${expression} — ${message}`);
      }
    },
  };
}

function parseDuration(duration: string): number {
  const match = duration.match(/^(\d+)\s*(ms|s|m|h|d|days?|hours?|minutes?|seconds?)$/i);

  if (!match) {
    throw new Error(`Invalid duration format: ${duration}`);
  }

  const value = parseInt(match[1], 10);
  const unit = match[2].toLowerCase();

  const multipliers: Record<string, number> = {
    ms: 1,
    s: 1000,
    second: 1000,
    seconds: 1000,
    m: 60 * 1000,
    minute: 60 * 1000,
    minutes: 60 * 1000,
    h: 60 * 60 * 1000,
    hour: 60 * 60 * 1000,
    hours: 60 * 60 * 1000,
    d: 24 * 60 * 60 * 1000,
    day: 24 * 60 * 60 * 1000,
    days: 24 * 60 * 60 * 1000,
  };

  return value * (multipliers[unit] || 1);
}

function formatDuration(ms: number): string {
  if (ms < 1000) return `${ms}ms`;
  if (ms < 60000) return `${(ms / 1000).toFixed(1)}s`;
  if (ms < 3600000) return `${(ms / 60000).toFixed(1)}m`;
  if (ms < 86400000) return `${(ms / 3600000).toFixed(1)}h`;
  return `${(ms / 86400000).toFixed(1)}d`;
}
