import { z } from 'zod';

export type WorkflowTrigger =
  | { event: string; filter?: Record<string, any> }
  | { schedule: string };

export interface WorkflowConfig<TEvent = any> {
  id: string;
  name?: string;
  trigger: WorkflowTrigger;
  steps: WorkflowStepFunction<TEvent>;
}

export interface WorkflowContext<TEvent = any> {
  event: TEvent;
  step: StepHelpers;
  workflowId: string;
  executionId: string;
  tenantId: string;
  userId?: string;
}

export type WorkflowStepFunction<TEvent = any> = (
  context: WorkflowContext<TEvent>
) => Promise<any>;

export interface StepHelpers {
  run<T>(id: string, fn: () => Promise<T>): Promise<T>;
  sendEmail(id: string, config: EmailConfig): Promise<void>;
  sendNotification(id: string, config: NotificationConfig): Promise<void>;
  createTask(id: string, config: TaskConfig): Promise<void>;
  webhook(id: string, config: WebhookConfig): Promise<any>;
  waitFor(duration: string | number): Promise<void>;
  condition(expression: string | boolean): Promise<boolean>;
}

export interface EmailConfig {
  to: string | string[];
  subject: string;
  body: string;
  from?: string;
  cc?: string | string[];
  bcc?: string | string[];
  attachments?: Array<{
    filename: string;
    content: string | Buffer;
  }>;
}

export interface NotificationConfig {
  message: string;
  channel?: string;
  priority?: 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT';
  recipients?: string[];
}

export interface TaskConfig {
  title: string;
  description?: string;
  priority?: 'LOW' | 'MEDIUM' | 'HIGH';
  dueDate?: Date | string;
  assignee?: string;
  dealId?: string;
  leadId?: string;
}

export interface WebhookConfig {
  url: string;
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  headers?: Record<string, string>;
  body?: any;
  timeout?: number;
}

export interface WorkflowExecuteOptions {
  apiUrl?: string;
  apiKey?: string;
}

export interface Workflow<TEvent = any> {
  id: string;
  name?: string;
  trigger: WorkflowTrigger;
  execute: (
    context: Omit<WorkflowContext<TEvent>, 'step'>,
    options?: WorkflowExecuteOptions
  ) => Promise<any>;
}
