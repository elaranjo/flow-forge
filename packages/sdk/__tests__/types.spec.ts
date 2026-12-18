/* ------------------------------------------------------------------
 *  Type definitions — runtime shape tests.
 *
 *  TypeScript interfaces are erased at runtime, so these tests
 *  validate that objects matching each exported type have the
 *  required properties (contract test).
 * ------------------------------------------------------------------ */

import type {
  WorkflowConfig,
  WorkflowContext,
  StepHelpers,
  EmailConfig,
  NotificationConfig,
  TaskConfig,
  WebhookConfig,
  WorkflowTrigger,
} from '../src/types';
import { createWorkflow } from '../src/create-workflow';

// Helpers that accept typed params and return the same object.
// If a property is missing, TypeScript will catch it at compile time.
function makeEmailConfig(c: EmailConfig): EmailConfig {
  return c;
}
function makeNotificationConfig(c: NotificationConfig): NotificationConfig {
  return c;
}
function makeTaskConfig(c: TaskConfig): TaskConfig {
  return c;
}
function makeWebhookConfig(c: WebhookConfig): WebhookConfig {
  return c;
}

describe('Type definitions', () => {
  describe('WorkflowTrigger', () => {
    it('should accept an event trigger', () => {
      const trigger: WorkflowTrigger = { event: 'lead.created' };
      expect(trigger).toHaveProperty('event');
    });

    it('should accept an event trigger with filter', () => {
      const trigger: WorkflowTrigger = {
        event: 'deal.status.changed',
        filter: { status: 'WON' },
      };
      expect(trigger).toHaveProperty('event');
      expect(trigger).toHaveProperty('filter');
    });

    it('should accept a schedule trigger', () => {
      const trigger: WorkflowTrigger = { schedule: '0 9 * * 1' };
      expect(trigger).toHaveProperty('schedule');
    });
  });

  describe('WorkflowConfig', () => {
    it('should require id, trigger, and steps', () => {
      const config: WorkflowConfig = {
        id: 'test-wf',
        trigger: { event: 'lead.created' },
        steps: async () => {},
      };

      expect(config).toHaveProperty('id');
      expect(config).toHaveProperty('trigger');
      expect(config).toHaveProperty('steps');
    });

    it('should accept optional name', () => {
      const config: WorkflowConfig = {
        id: 'wf',
        name: 'My Workflow',
        trigger: { event: 'x' },
        steps: async () => {},
      };
      expect(config.name).toBe('My Workflow');
    });

    it('should be usable with createWorkflow', () => {
      const config: WorkflowConfig = {
        id: 'valid-config',
        trigger: { event: 'test' },
        steps: async () => ({ ok: true }),
      };
      const wf = createWorkflow(config);
      expect(wf.id).toBe('valid-config');
    });
  });

  describe('WorkflowContext', () => {
    it('should include event, step, workflowId, executionId, tenantId', () => {
      const helpers: StepHelpers = {
        run: jest.fn(),
        sendEmail: jest.fn(),
        sendNotification: jest.fn(),
        createTask: jest.fn(),
        webhook: jest.fn(),
        waitFor: jest.fn(),
        condition: jest.fn(),
      };

      const ctx: WorkflowContext = {
        event: { lead: { id: 1 } },
        step: helpers,
        workflowId: 'wf-1',
        executionId: 'exec-1',
        tenantId: 'tenant-1',
      };

      expect(ctx.tenantId).toBe('tenant-1');
      expect(ctx.workflowId).toBe('wf-1');
      expect(ctx.executionId).toBe('exec-1');
      expect(ctx.event).toEqual({ lead: { id: 1 } });
      expect(ctx.step).toBe(helpers);
    });

    it('should accept optional userId', () => {
      const ctx: WorkflowContext = {
        event: {},
        step: {} as StepHelpers,
        workflowId: 'a',
        executionId: 'b',
        tenantId: 'c',
        userId: 'user-42',
      };
      expect(ctx.userId).toBe('user-42');
    });
  });

  describe('EmailConfig', () => {
    it('should have to, subject, body', () => {
      const email = makeEmailConfig({
        to: 'user@example.com',
        subject: 'Welcome!',
        body: 'Hello',
      });

      expect(email.to).toBe('user@example.com');
      expect(email.subject).toBe('Welcome!');
      expect(email.body).toBe('Hello');
    });

    it('should accept optional fields (from, cc, bcc, attachments)', () => {
      const email = makeEmailConfig({
        to: ['a@test.com', 'b@test.com'],
        subject: 'S',
        body: 'B',
        from: 'noreply@test.com',
        cc: 'cc@test.com',
        bcc: ['hidden@test.com'],
        attachments: [{ filename: 'f.png', content: '...' }],
      });
      expect(email.from).toBe('noreply@test.com');
      expect(email.cc).toBe('cc@test.com');
      expect(email.bcc).toEqual(['hidden@test.com']);
      expect(email.attachments).toHaveLength(1);
    });
  });

  describe('NotificationConfig', () => {
    it('should have message', () => {
      const n = makeNotificationConfig({ message: 'Alert' });
      expect(n.message).toBe('Alert');
    });

    it('should accept channel, priority, recipients', () => {
      const n = makeNotificationConfig({
        message: 'M',
        channel: 'sales',
        priority: 'HIGH',
        recipients: ['a@test.com'],
      });
      expect(n.channel).toBe('sales');
      expect(n.priority).toBe('HIGH');
      expect(n.recipients).toEqual(['a@test.com']);
    });
  });

  describe('TaskConfig', () => {
    it('should have title', () => {
      const t = makeTaskConfig({ title: 'Onboard' });
      expect(t.title).toBe('Onboard');
    });

    it('should accept optional description, priority, dates, assignee, ids', () => {
      const t = makeTaskConfig({
        title: 'T',
        description: 'Desc',
        priority: 'MEDIUM',
        dueDate: '2025-12-31',
        assignee: 'user-1',
        dealId: 'd-1',
        leadId: 'l-1',
      });
      expect(t.description).toBe('Desc');
      expect(t.assignee).toBe('user-1');
      expect(t.dealId).toBe('d-1');
      expect(t.leadId).toBe('l-1');
    });
  });

  describe('WebhookConfig', () => {
    it('should have url', () => {
      const w = makeWebhookConfig({ url: 'https://api.example.com/hook' });
      expect(w.url).toBe('https://api.example.com/hook');
    });

    it('should accept optional method, headers, body, timeout', () => {
      const w = makeWebhookConfig({
        url: 'https://api.example.com/hook',
        method: 'PUT',
        headers: { Authorization: 'Bearer t' },
        body: { id: 1 },
        timeout: 3000,
      });
      expect(w.method).toBe('PUT');
      expect(w.headers).toEqual({ Authorization: 'Bearer t' });
      expect(w.body).toEqual({ id: 1 });
      expect(w.timeout).toBe(3000);
    });
  });
});
