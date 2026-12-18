import { Test, TestingModule } from '@nestjs/testing';
import { ForbiddenException } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { LeadsService } from './leads.service';
import { PrismaService } from '../../prisma/prisma.service';
import { ActivityService } from '../activity/activity.service';
import { LEAD_EVENTS, LeadCreatedEvent, LeadUpdatedEvent, LeadDeletedEvent } from './lead.events';
import type { Lead } from './leads.dto';
import { LeadAssignmentService } from './lead-assignment.service';

describe('LeadsService', () => {
  let service: LeadsService;
  let prisma: PrismaService;
  let eventEmitter: EventEmitter2;
  let activityService: ActivityService;

  const mockPrismaService = {
    lead: {
      create: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
      findFirstOrThrow: jest.fn(),
      findMany: jest.fn(),
      count: jest.fn(),
      updateMany: jest.fn(),
      deleteMany: jest.fn(),
    },
  };

  const mockEventEmitter = {
    emit: jest.fn(),
  };

  const mockActivityService = {
    logCreated: jest.fn(),
    logUpdated: jest.fn(),
    logDeleted: jest.fn(),
  };

  const mockLeadAssignmentService = {
    runAtomically: jest.fn(async (work: (tx: any) => Promise<unknown>) => work({ lead: { create: mockPrismaService.lead.create }, activityLog: { create: jest.fn() } })),
    resolveOwner: jest.fn(async (_tx: unknown, _tenantId: string, ownerId?: string | null) => ({ ownerId: ownerId ?? null, automaticallyAssigned: false })),
  };

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        LeadsService,
        {
          provide: PrismaService,
          useValue: mockPrismaService,
        },
        {
          provide: EventEmitter2,
          useValue: mockEventEmitter,
        },
        {
          provide: ActivityService,
          useValue: mockActivityService,
        },
        { provide: LeadAssignmentService, useValue: mockLeadAssignmentService },
      ],
    }).compile();

    service = module.get<LeadsService>(LeadsService);
    prisma = module.get<PrismaService>(PrismaService);
    eventEmitter = module.get<EventEmitter2>(EventEmitter2);
    activityService = module.get<ActivityService>(ActivityService);

    jest.clearAllMocks();
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('create', () => {
    it('rejects a tenant override that differs from the authenticated tenant', async () => {
      await expect(service.create({ name: 'Cross Tenant', tenantId: 'tenant-foreign' }, 'tenant-123', 'user-123'))
        .rejects.toBeInstanceOf(ForbiddenException);
      expect(mockLeadAssignmentService.runAtomically).not.toHaveBeenCalled();
    });

    it('should create a lead and emit lead.created event', async () => {
      const tenantId = 'tenant-123';
      const userId = 'user-123';
      const createData = {
        name: 'John Doe',
        email: 'john@example.com',
        company: 'Acme Inc',
        status: 'NEW' as const,
      };

      const createdLead = {
        id: 'lead-123',
        ...createData,
        tenantId,
        ownerId: null,
        companyId: null,
        contactId: null,
        score: 0,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      mockPrismaService.lead.create.mockResolvedValue(createdLead);

      const result = await service.create(createData, tenantId, userId);

      expect(result).toMatchObject({
        id: 'lead-123',
        name: 'John Doe',
        email: 'john@example.com',
      });

      expect(mockActivityService.logCreated).toHaveBeenCalledWith(
        'LEAD',
        'lead-123',
        tenantId,
        userId,
        expect.objectContaining({
          name: 'John Doe',
          email: 'john@example.com',
          status: 'NEW',
        }),
      );

      expect(mockEventEmitter.emit).toHaveBeenCalledWith(
        LEAD_EVENTS.CREATED,
        expect.any(LeadCreatedEvent),
      );

      const emittedEvent = mockEventEmitter.emit.mock.calls[0][1] as LeadCreatedEvent;
      expect(emittedEvent.leadId).toBe('lead-123');
      expect(emittedEvent.tenantId).toBe(tenantId);
      expect(emittedEvent.userId).toBe(userId);
    });
  });

  describe('get merged lead', () => {
    it('resolves a tombstoned lead to its current primary record', async () => {
      mockPrismaService.lead.findFirstOrThrow
        .mockResolvedValueOnce({ id: 'origin-1', tenantId: 'tenant-1', mergedIntoId: 'primary-1' })
        .mockResolvedValueOnce({ id: 'primary-1', tenantId: 'tenant-1', mergedIntoId: null, name: 'Primary', status: 'NEW', score: 0, createdAt: new Date(), updatedAt: new Date() });

      const lead = await service.get({ id: 'origin-1' }, 'tenant-1');

      expect(lead.id).toBe('primary-1');
      expect(mockPrismaService.lead.findFirstOrThrow).toHaveBeenNthCalledWith(2, { where: { id: 'primary-1', tenantId: 'tenant-1' } });
    });
  });

  describe('update', () => {
    it('should update a lead and emit lead.updated event when changes occur', async () => {
      const tenantId = 'tenant-123';
      const userId = 'user-123';
      const leadId = 'lead-123';

      const existingLead = {
        id: leadId,
        name: 'John Doe',
        email: 'john@example.com',
        company: 'Acme Inc',
        status: 'NEW' as const,
        tenantId,
        ownerId: null,
        companyId: null,
        contactId: null,
        score: 0,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      const updatedLead = {
        ...existingLead,
        status: 'IN_PROGRESS' as const,
        updatedAt: new Date(),
      };

      mockPrismaService.lead.findFirstOrThrow.mockResolvedValue(existingLead);
      mockPrismaService.lead.update.mockResolvedValue(updatedLead);

      const result = await service.update(
        {
          id: leadId,
          data: { status: 'IN_PROGRESS' },
        },
        tenantId,
        userId,
      );

      expect(result.status).toBe('IN_PROGRESS');

      expect(mockActivityService.logUpdated).toHaveBeenCalledWith(
        'LEAD',
        leadId,
        tenantId,
        userId,
        expect.objectContaining({
          status: { from: 'NEW', to: 'IN_PROGRESS' },
        }),
      );

      expect(mockEventEmitter.emit).toHaveBeenCalledWith(
        LEAD_EVENTS.UPDATED,
        expect.any(LeadUpdatedEvent),
      );

      expect(mockEventEmitter.emit).toHaveBeenCalledWith(
        LEAD_EVENTS.STATUS_CHANGED,
        expect.any(Object),
      );
    });
  });

  describe('remove', () => {
    it('should delete a lead and emit lead.deleted event', async () => {
      const tenantId = 'tenant-123';
      const userId = 'user-123';
      const leadId = 'lead-123';

      const existingLead = {
        id: leadId,
        name: 'John Doe',
        email: 'john@example.com',
        company: 'Acme Inc',
        status: 'NEW' as const,
        tenantId,
        ownerId: null,
        companyId: null,
        contactId: null,
        score: 0,
        createdAt: new Date(),
        updatedAt: new Date(),
      };

      mockPrismaService.lead.findFirstOrThrow.mockResolvedValue(existingLead);
      mockPrismaService.lead.delete.mockResolvedValue(existingLead);

      await service.remove({ id: leadId }, tenantId, userId);

      expect(mockActivityService.logDeleted).toHaveBeenCalledWith('LEAD', leadId, tenantId, userId);

      expect(mockEventEmitter.emit).toHaveBeenCalledWith(
        LEAD_EVENTS.DELETED,
        expect.any(LeadDeletedEvent),
      );

      const emittedEvent = mockEventEmitter.emit.mock.calls[0][1] as LeadDeletedEvent;
      expect(emittedEvent.leadId).toBe(leadId);
      expect(emittedEvent.tenantId).toBe(tenantId);
      expect(emittedEvent.userId).toBe(userId);
    });
  });
});
