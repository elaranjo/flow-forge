import { Test, TestingModule } from '@nestjs/testing';
import { WorkflowExecutor } from './workflow.executor';
import { PrismaService } from '../../prisma/prisma.service';
import { WorkflowValidator } from './workflow.validator';
import { NotificationEmailService } from '../notifications/notification-email.service';
import { PluginRegistryService } from '../plugins/plugin-registry.service';
import { ResendProvider } from '../email/resend.provider';
import { ScriptSandboxService } from './script-sandbox.service';
import { WORKFLOW_EXECUTOR_ERRORS } from './workflow-executor.errors';
import type { WorkflowDefinition } from './workflow-dsl.schema';
import * as businessMetrics from '../../metrics/business-metrics';

describe('WorkflowExecutor', () => {
  let executor: WorkflowExecutor;
  let prisma: {
    workflow: { findUnique: jest.Mock };
    workflowExecution: { create: jest.Mock; update: jest.Mock };
    workflowExecutionLog: { create: jest.Mock };
    notification: { create: jest.Mock };
  };

  const mockValidator = {
    validate: jest.fn().mockReturnValue({ valid: true, errors: [] }),
  };

  const mockEmailService = {};
  const mockPluginRegistry = { executePlugin: jest.fn() };
  const mockResendProvider = { send: jest.fn() };

  const buildDefinition = (nodes: any[]): WorkflowDefinition =>
    ({
      nodes,
      edges: [],
    }) as unknown as WorkflowDefinition;

  const buildNode = (overrides: Record<string, any> = {}) => ({
    id: 'node-1',
    type: 'TRIGGER',
    name: 'Trigger',
    config: {},
    ...overrides,
  });

  beforeEach(async () => {
    jest.spyOn(businessMetrics.workflowExecutionsTotal, 'add');
    jest.spyOn(businessMetrics, 'recordWorkflowDuration');
    prisma = {
      workflow: { findUnique: jest.fn() },
      workflowExecution: { create: jest.fn(), update: jest.fn() },
      workflowExecutionLog: { create: jest.fn() },
      notification: { create: jest.fn() },
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        WorkflowExecutor,
        { provide: PrismaService, useValue: prisma },
        { provide: WorkflowValidator, useValue: mockValidator },
        { provide: NotificationEmailService, useValue: mockEmailService },
        { provide: PluginRegistryService, useValue: mockPluginRegistry },
        { provide: ResendProvider, useValue: mockResendProvider },
        { provide: ScriptSandboxService, useValue: { runScript: jest.fn() } },
      ],
    }).compile();

    executor = module.get<WorkflowExecutor>(WorkflowExecutor);
  });

  afterEach(() => {
    jest.restoreAllMocks();
    jest.clearAllMocks();
  });

  const runSingleNode = async (node: any) => {
    const trigger = buildNode({ id: 'trigger-1', type: 'TRIGGER', name: 'Trigger' });
    prisma.workflow.findUnique.mockResolvedValue({
      id: 'workflow-1',
      status: 'ACTIVE',
      definition: {
        nodes: [trigger, node],
        edges: [{ id: 'e1', source: 'trigger-1', target: node.id }],
      },
    });
    prisma.workflowExecution.create.mockResolvedValue({
      id: 'exec-1',
      workflowId: 'workflow-1',
      status: 'RUNNING',
    });
    prisma.workflowExecution.update.mockResolvedValue({});
    prisma.workflowExecutionLog.create.mockResolvedValue({});
    return executor.execute({
      workflowId: 'workflow-1',
      input: {},
      context: { tenantId: 'tenant-1', userId: 'user-1' },
    });
  };

  describe('NOTIFICATION node', () => {
    it('persists an IN_APP notification with expected payload and reports success', async () => {
      prisma.notification.create.mockResolvedValue({ id: 'notif-1' });

      const node = buildNode({
        type: 'NOTIFICATION',
        config: {
          notificationType: 'IN_APP',
          recipientType: 'USER',
          recipientId: 'user-42',
          title: 'Hello',
          message: 'Body text',
        },
      });

      const result = await runSingleNode(node);

      expect(prisma.notification.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          tenantId: 'tenant-1',
          userId: 'user-42',
          title: 'Hello',
          message: 'Body text',
          metadata: expect.objectContaining({
            workflowId: 'workflow-1',
            executionId: 'exec-1',
            nodeId: 'node-1',
            notificationType: 'IN_APP',
            recipientType: 'USER',
          }),
        }),
      });
      expect(result.success).toBe(true);
      expect(businessMetrics.workflowExecutionsTotal.add).toHaveBeenCalledWith(1, { status: 'success', workflow_type: 'api_sync' });
      expect(businessMetrics.recordWorkflowDuration).toHaveBeenCalledWith(expect.any(Number), { status: 'success', workflow_type: 'api_sync' });
      expect(result.output).toEqual(
        expect.objectContaining({
          'node-1': expect.objectContaining({
            notificationSent: true,
            notificationId: 'notif-1',
          }),
        })
      );
    });

    it('fails with NOTIFICATION_CHANNEL_UNSUPPORTED for PUSH channel', async () => {
      const node = buildNode({
        type: 'NOTIFICATION',
        config: {
          notificationType: 'PUSH',
          recipientType: 'USER',
          recipientId: 'user-42',
          message: 'Hi',
        },
      });

      const result = await runSingleNode(node);

      expect(result.success).toBe(false);
      expect(result.errorCode).toBe(WORKFLOW_EXECUTOR_ERRORS.NOTIFICATION_CHANNEL_UNSUPPORTED);
      expect(result.error).toContain('PUSH');
      expect(prisma.notification.create).not.toHaveBeenCalled();
    });

    it('fails with NOTIFICATION_CHANNEL_UNSUPPORTED for SMS channel', async () => {
      const node = buildNode({
        type: 'NOTIFICATION',
        config: {
          notificationType: 'SMS',
          recipientType: 'USER',
          recipientId: 'user-42',
          message: 'Hi',
        },
      });

      const result = await runSingleNode(node);

      expect(result.success).toBe(false);
      expect(result.errorCode).toBe(WORKFLOW_EXECUTOR_ERRORS.NOTIFICATION_CHANNEL_UNSUPPORTED);
      expect(result.error).toContain('SMS');
      expect(prisma.notification.create).not.toHaveBeenCalled();
    });
  });

  describe('CUSTOM action node', () => {
    it('fails with CUSTOM_SCRIPT_UNSUPPORTED', async () => {
      const node = buildNode({
        type: 'ACTION',
        config: { actionType: 'CUSTOM', customScript: 'console.log(1)' },
      });

      const result = await runSingleNode(node);

      expect(result.success).toBe(false);
      expect(result.errorCode).toBe(WORKFLOW_EXECUTOR_ERRORS.CUSTOM_SCRIPT_UNSUPPORTED);
      expect(result.error).toContain('Custom scripts');
      expect(businessMetrics.workflowExecutionsTotal.add).toHaveBeenCalledWith(1, { status: 'error', workflow_type: 'api_sync' });
    });
  });

  describe('Instagram integration node', () => {
    it('fails with CHANNEL_INSTAGRAM_UNSUPPORTED', async () => {
      const node = buildNode({
        type: 'ACTION',
        config: { actionType: 'SEND_MESSAGE' },
        data: { originalType: 'instagramMessage' },
      });

      const result = await runSingleNode(node);

      expect(result.success).toBe(false);
      expect(result.errorCode).toBe(WORKFLOW_EXECUTOR_ERRORS.CHANNEL_INSTAGRAM_UNSUPPORTED);
      expect(result.error).toContain('Instagram');
    });
  });
});
