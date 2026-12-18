import { Test, TestingModule } from '@nestjs/testing';
import { WorkflowTriggerService } from './workflow-trigger.service';
import { PrismaService } from '../../prisma/prisma.service';
import { WorkflowExecutor } from './workflow.executor';
import { LeadCreatedEvent, LEAD_EVENTS } from '../leads/lead.events';
import type { Lead } from '../leads/leads.dto';

describe('WorkflowTriggerService', () => {
  let service: WorkflowTriggerService;
  let prisma: PrismaService;
  let workflowExecutor: WorkflowExecutor;

  const mockPrismaService = {
    workflow: {
      findMany: jest.fn(),
    },
  };

  const mockWorkflowExecutor = {
    execute: jest.fn(),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        WorkflowTriggerService,
        {
          provide: PrismaService,
          useValue: mockPrismaService,
        },
        {
          provide: WorkflowExecutor,
          useValue: mockWorkflowExecutor,
        },
      ],
    }).compile();

    service = module.get<WorkflowTriggerService>(WorkflowTriggerService);
    prisma = module.get<PrismaService>(PrismaService);
    workflowExecutor = module.get<WorkflowExecutor>(WorkflowExecutor);

    jest.clearAllMocks();
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('handleLeadCreated', () => {
    it('should trigger workflows matching lead.created event', async () => {
      const tenantId = 'tenant-123';
      const userId = 'user-123';
      const leadId = 'lead-123';

      const lead: Lead = {
        id: leadId,
        name: 'John Doe',
        email: 'john@example.com',
        company: 'Acme Inc',
        status: 'NEW',
        tenantId,
        ownerId: null,
        score: 0,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      const event = new LeadCreatedEvent(leadId, tenantId, lead, userId);

      const matchingWorkflow = {
        id: 'workflow-123',
        name: 'Welcome New Lead',
        status: 'ACTIVE',
        tenantId,
        definition: {
          nodes: [
            {
              id: 'trigger-1',
              type: 'TRIGGER',
              name: 'Lead Created',
              config: {
                triggerType: 'EVENT',
                eventType: LEAD_EVENTS.CREATED,
              },
              position: { x: 0, y: 0 },
            },
            {
              id: 'action-1',
              type: 'ACTION',
              name: 'Create Task',
              config: {
                actionType: 'CREATE_TASK',
                fields: {
                  title: 'Follow up with {{lead.name}}',
                },
              },
              position: { x: 200, y: 0 },
            },
          ],
          edges: [
            {
              id: 'edge-1',
              source: 'trigger-1',
              target: 'action-1',
            },
          ],
        },
        version: 1,
        createdBy: userId,
        createdAt: new Date(),
        updatedAt: new Date(),
        clonedFrom: null,
      };

      const nonMatchingWorkflow = {
        id: 'workflow-456',
        name: 'Deal Won',
        status: 'ACTIVE',
        tenantId,
        definition: {
          nodes: [
            {
              id: 'trigger-2',
              type: 'TRIGGER',
              name: 'Deal Won',
              config: {
                triggerType: 'EVENT',
                eventType: 'deal.won',
              },
              position: { x: 0, y: 0 },
            },
          ],
          edges: [],
        },
        version: 1,
        createdBy: userId,
        createdAt: new Date(),
        updatedAt: new Date(),
        clonedFrom: null,
      };

      mockPrismaService.workflow.findMany.mockResolvedValue([
        matchingWorkflow,
        nonMatchingWorkflow,
      ]);

      mockWorkflowExecutor.execute.mockResolvedValue({
        success: true,
        executedNodes: ['trigger-1', 'action-1'],
      });

      await service.handleLeadCreated(event);

      expect(mockPrismaService.workflow.findMany).toHaveBeenCalledWith({
        where: {
          tenantId,
          status: 'ACTIVE',
        },
      });

      expect(mockWorkflowExecutor.execute).toHaveBeenCalledTimes(1);
      expect(mockWorkflowExecutor.execute).toHaveBeenCalledWith({
        workflowId: 'workflow-123',
        input: {
          leadId,
          lead,
          userId,
          timestamp: event.timestamp,
        },
        context: {
          tenantId,
          userId,
          entityId: leadId,
          entityType: 'LEAD',
        },
      });
    });

    it('should handle workflow execution errors gracefully', async () => {
      const tenantId = 'tenant-123';
      const userId = 'user-123';
      const leadId = 'lead-123';

      const lead: Lead = {
        id: leadId,
        name: 'John Doe',
        email: 'john@example.com',
        company: null,
        status: 'NEW',
        tenantId,
        ownerId: null,
        score: 0,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      const event = new LeadCreatedEvent(leadId, tenantId, lead, userId);

      const workflow = {
        id: 'workflow-123',
        name: 'Failing Workflow',
        status: 'ACTIVE',
        tenantId,
        definition: {
          nodes: [
            {
              id: 'trigger-1',
              type: 'TRIGGER',
              name: 'Lead Created',
              config: {
                triggerType: 'EVENT',
                eventType: LEAD_EVENTS.CREATED,
              },
              position: { x: 0, y: 0 },
            },
          ],
          edges: [],
        },
        version: 1,
        createdBy: userId,
        createdAt: new Date(),
        updatedAt: new Date(),
        clonedFrom: null,
      };

      mockPrismaService.workflow.findMany.mockResolvedValue([workflow]);
      mockWorkflowExecutor.execute.mockRejectedValue(new Error('Workflow execution failed'));

      await expect(service.handleLeadCreated(event)).resolves.not.toThrow();

      expect(mockWorkflowExecutor.execute).toHaveBeenCalled();
    });

    it('should not trigger workflows when no matching workflows exist', async () => {
      const tenantId = 'tenant-123';
      const userId = 'user-123';
      const leadId = 'lead-123';

      const lead: Lead = {
        id: leadId,
        name: 'John Doe',
        email: 'john@example.com',
        company: null,
        status: 'NEW',
        tenantId,
        ownerId: null,
        score: 0,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      const event = new LeadCreatedEvent(leadId, tenantId, lead, userId);

      mockPrismaService.workflow.findMany.mockResolvedValue([]);

      await service.handleLeadCreated(event);

      expect(mockWorkflowExecutor.execute).not.toHaveBeenCalled();
    });
  });
});
