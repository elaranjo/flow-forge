import { Test, TestingModule } from '@nestjs/testing';
import { HttpException, HttpStatus } from '@nestjs/common';
import { WorkflowCompatController } from './workflow-compat.controller';
import { WorkflowCodeParserService } from './workflow-code-parser.service';
import { PrismaService } from '../../prisma/prisma.service';
import { WorkflowsService } from './workflows.service';
import { EmailService } from '../email/email.service';
import { NotificationsService } from '../notifications/notifications.service';
import { TasksService } from '../tasks/tasks.service';

jest.mock('./workflows.service', () => ({
  WorkflowsService: jest.fn().mockImplementation(() => ({
    createWorkflow: jest.fn(),
    executeWorkflow: jest.fn(),
  })),
}));
jest.mock('./workflow-code-parser.service', () => ({
  WorkflowCodeParserService: jest.fn().mockImplementation(() => ({
    extractWorkflowDefinition: jest.fn(),
  })),
}));
jest.mock('../email/email.service', () => ({
  EmailService: jest.fn().mockImplementation(() => ({ sendEmail: jest.fn() })),
}));
jest.mock('../notifications/notifications.service', () => ({
  NotificationsService: jest.fn().mockImplementation(() => ({ createNotification: jest.fn() })),
}));
jest.mock('../tasks/tasks.service', () => ({
  TasksService: jest.fn().mockImplementation(() => ({ create: jest.fn() })),
}));

const makeToken = (sub: string): string => {
  const header = Buffer.from(JSON.stringify({ alg: 'none' })).toString('base64');
  const payload = Buffer.from(JSON.stringify({ sub })).toString('base64');
  return `${header}.${payload}.signature`;
};

describe('WorkflowCompatController', () => {
  let controller: WorkflowCompatController;
  let prisma: { user: { findUnique: jest.Mock }; tenant: { findUnique: jest.Mock }; workflow: { update: jest.Mock } };
  let workflowsService: { createWorkflow: jest.Mock; executeWorkflow: jest.Mock };
  let codeParser: { extractWorkflowDefinition: jest.Mock };
  let emailService: { sendEmail: jest.Mock };
  let notificationsService: { createNotification: jest.Mock };
  let tasksService: { create: jest.Mock };

  const user = { id: 'user-1', tenantId: 'tenant-1', email: 'u@example.com', tenant: { id: 'tenant-1' } };
  const tenant = { id: 'tenant-1', name: 'Acme' };

  beforeEach(async () => {
    prisma = {
      user: { findUnique: jest.fn().mockResolvedValue(user) },
      tenant: { findUnique: jest.fn().mockResolvedValue(tenant) },
      workflow: { update: jest.fn().mockResolvedValue({}) },
    };
    workflowsService = {
      createWorkflow: jest.fn().mockResolvedValue({ id: 'wf-1', name: 'workflow' }),
      executeWorkflow: jest.fn().mockResolvedValue({ success: true, output: { ok: true }, executedNodes: [] }),
    };
    codeParser = {
      extractWorkflowDefinition: jest.fn().mockReturnValue({
        id: 'wf-1',
        name: 'My Workflow',
        trigger: { event: 'lead.created' },
      }),
    };
    emailService = { sendEmail: jest.fn().mockResolvedValue({ id: 'email-1' }) };
    notificationsService = { createNotification: jest.fn().mockResolvedValue({ id: 'notif-1' }) };
    tasksService = { create: jest.fn().mockResolvedValue({ id: 'task-1' }) };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [WorkflowCompatController],
      providers: [
        { provide: PrismaService, useValue: prisma },
        { provide: WorkflowsService, useValue: workflowsService },
        { provide: WorkflowCodeParserService, useValue: codeParser },
        { provide: EmailService, useValue: emailService },
        { provide: NotificationsService, useValue: notificationsService },
        { provide: TasksService, useValue: tasksService },
      ],
    }).compile();

    controller = module.get<WorkflowCompatController>(WorkflowCompatController);
  });

  const authedReq = () => ({ headers: { authorization: `Bearer ${makeToken('user-1')}` } });

  describe('deploy', () => {
    it('creates a workflow with valid auth', async () => {
      const result = await controller.deploy(authedReq(), { name: 'my-workflow', code: 'export const x = 1;' });

      expect(workflowsService.createWorkflow).toHaveBeenCalledWith(
        expect.objectContaining({ name: 'My Workflow', tenantId: 'tenant-1', userId: 'user-1' })
      );
      expect(result).toEqual({ id: 'wf-1', name: 'workflow' });
    });

    it('persists a definition derived from the submitted code', async () => {
      await controller.deploy(authedReq(), { name: 'my-workflow', code: 'export const x = 1;' });

      expect(workflowsService.createWorkflow).toHaveBeenCalledWith(
        expect.objectContaining({
          definition: {
            nodes: [
              expect.objectContaining({
                type: 'TRIGGER',
                config: expect.objectContaining({ triggerType: 'EVENT', eventType: 'lead.created' }),
              }),
            ],
            edges: [],
          },
        })
      );
    });

    it('returns 422 when code is missing', async () => {
      await expect(controller.deploy(authedReq(), { name: 'my-workflow' })).rejects.toThrow(
        new HttpException('code is required', HttpStatus.UNPROCESSABLE_ENTITY)
      );
      expect(workflowsService.createWorkflow).not.toHaveBeenCalled();
    });

    it('returns 422 with cause when code cannot be parsed', async () => {
      codeParser.extractWorkflowDefinition.mockImplementation(() => {
        throw new Error('No createWorkflow({...}) call found in the submitted code');
      });

      await expect(
        controller.deploy(authedReq(), { name: 'my-workflow', code: 'export const x = 1;' })
      ).rejects.toThrow(
        new HttpException(
          'Invalid workflow code: No createWorkflow({...}) call found in the submitted code',
          HttpStatus.UNPROCESSABLE_ENTITY
        )
      );
      expect(workflowsService.createWorkflow).not.toHaveBeenCalled();
    });
  });

  describe('auth failure', () => {
    it('returns 401 when no token is provided', async () => {
      await expect(controller.deploy({ headers: {} }, { name: 'x' })).rejects.toThrow(
        new HttpException('Unauthorized', HttpStatus.UNAUTHORIZED)
      );
    });

    it('returns 401 when the user is not found', async () => {
      prisma.user.findUnique.mockResolvedValue(null);
      await expect(controller.deploy(authedReq(), { name: 'x' })).rejects.toThrow(
        new HttpException('Unauthorized', HttpStatus.UNAUTHORIZED)
      );
    });
  });

  describe('test', () => {
    it('creates, activates and executes a workflow', async () => {
      const result = await controller.test(authedReq(), {
        name: 'wf',
        code: 'export const x = 1;',
        input: { lead: 'x' },
      });

      expect(prisma.workflow.update).toHaveBeenCalledWith({
        where: { id: 'wf-1' },
        data: { status: 'ACTIVE' },
      });
      expect(workflowsService.executeWorkflow).toHaveBeenCalledWith({
        workflowId: 'wf-1',
        input: { lead: 'x' },
        context: { tenantId: 'tenant-1', userId: 'user-1' },
      });
      expect(result.status).toBe('COMPLETED');
      expect(result.output).toEqual({ ok: true });
    });
  });

  describe('actions', () => {
    it('delegates email action', async () => {
      const result = await controller.actionEmail(authedReq(), {
        executionId: 'e1',
        stepId: 's1',
        config: { to: 'a@b.com', subject: 'Hi', body: 'Body' },
      });

      expect(emailService.sendEmail).toHaveBeenCalledWith(
        { to: 'a@b.com', subject: 'Hi', body: 'Body' },
        'tenant-1',
        'user-1'
      );
      expect(result).toEqual({ success: true, emailId: 'email-1' });
    });

    it('delegates notification action', async () => {
      const result = await controller.actionNotification(authedReq(), {
        executionId: 'e1',
        stepId: 's1',
        config: { message: 'Hello', channel: 'sales' },
      });

      expect(notificationsService.createNotification).toHaveBeenCalledWith(
        expect.objectContaining({ tenantId: 'tenant-1', userId: 'user-1', message: 'Hello' })
      );
      expect(result).toEqual({ success: true, notificationId: 'notif-1' });
    });

    it('delegates task action', async () => {
      const result = await controller.actionTask(authedReq(), {
        executionId: 'e1',
        stepId: 's1',
        config: { title: 'Follow up' },
      });

      expect(tasksService.create).toHaveBeenCalledWith(
        expect.objectContaining({ title: 'Follow up' }),
        'tenant-1'
      );
      expect(result).toEqual({ success: true, taskId: 'task-1' });
    });

    it('returns 403 on tenant mismatch', async () => {
      await expect(
        controller.actionTask(authedReq(), {
          executionId: 'e1',
          stepId: 's1',
          config: { title: 'x' },
          tenantId: 'other-tenant',
        })
      ).rejects.toThrow(new HttpException('Tenant mismatch', HttpStatus.FORBIDDEN));
    });
  });
});
