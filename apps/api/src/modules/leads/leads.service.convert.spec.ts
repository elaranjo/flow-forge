import { Test, TestingModule } from '@nestjs/testing';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { LeadsService } from './leads.service';
import { PrismaService } from '../../prisma/prisma.service';
import { ActivityService } from '../activity/activity.service';
import { LeadAssignmentService } from './lead-assignment.service';
import { LEAD_EVENTS, LeadConvertedEvent } from './lead.events';

describe('LeadsService - convertToDeal', () => {
  let service: LeadsService;
  let prisma: PrismaService;
  let eventEmitter: EventEmitter2;
  let activityService: ActivityService;

  const mockPrismaService: any = {
    lead: {
      findFirstOrThrow: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      findUniqueOrThrow: jest.fn(),
    },
    tenant: { findUnique: jest.fn().mockResolvedValue({ defaultCurrencyCode: 'BRL' }) },
    deal: {
      create: jest.fn(),
      findUniqueOrThrow: jest.fn(),
    },
    pipeline: {
      findFirst: jest.fn(),
    },
    $transaction: jest.fn((callback: (tx: any) => unknown) => callback(mockPrismaService)),
    stageMovementHistory: { create: jest.fn() },
    dealOutcomeEvent: { create: jest.fn() },
    leadConversionEvent: { create: jest.fn() },
    pipelineStage: { findFirst: jest.fn().mockResolvedValue({ id: 'stage-123' }) },
  };

  const mockEventEmitter = {
    emit: jest.fn(),
  };

  const mockActivityService = {
    logCreated: jest.fn(),
    logUpdated: jest.fn(),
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
        { provide: LeadAssignmentService, useValue: {} },
      ],
    }).compile();

    service = module.get<LeadsService>(LeadsService);
    prisma = module.get<PrismaService>(PrismaService);
    eventEmitter = module.get<EventEmitter2>(EventEmitter2);
    activityService = module.get<ActivityService>(ActivityService);

    jest.clearAllMocks();
  });

  it('should convert lead to deal successfully', async () => {
    const tenantId = 'tenant-123';
    const userId = 'user-123';
    const leadId = 'lead-123';

    const existingLead = {
      id: leadId,
      name: 'John Doe',
      email: 'john@example.com',
      company: 'Acme Inc',
      status: 'IN_PROGRESS',
      tenantId,
      ownerId: userId,
      companyId: 'company-123',
      contactId: 'contact-123',
      score: 85,
      pipelineStageId: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    const defaultPipeline = {
      id: 'pipeline-123',
      name: 'Sales Pipeline',
      tenantId,
      isDefault: true,
      stages: [
        {
          id: 'stage-123',
          name: 'Qualification',
          order: 1,
        },
      ],
    };

    const createdDeal = {
      id: 'deal-123',
      title: 'Deal - John Doe',
      value: '10000',
      status: 'QUALIFIED',
      tenantId,
      leadId,
      companyId: 'company-123',
      contactId: 'contact-123',
      ownerId: userId,
      pipelineStageId: 'stage-123',
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    const updatedLead = {
      ...existingLead,
      status: 'CONVERTED',
      updatedAt: new Date(),
    };

    mockPrismaService.lead.findFirstOrThrow.mockResolvedValue(existingLead);
    mockPrismaService.pipeline.findFirst.mockResolvedValue(defaultPipeline);
    mockPrismaService.deal.create.mockResolvedValue(createdDeal);
    mockPrismaService.deal.findUniqueOrThrow.mockResolvedValue(createdDeal);
    mockPrismaService.lead.updateMany.mockResolvedValue({ count: 1 });
    mockPrismaService.lead.findUniqueOrThrow.mockResolvedValue(updatedLead);

    const result = await service.convertToDeal(
      leadId,
      {
        title: 'Deal - John Doe',
        value: '10000',
      },
      tenantId,
      userId,
    );

    expect(result.lead.status).toBe('CONVERTED');
    expect(result.deal.id).toBe('deal-123');
    expect(result.deal.leadId).toBe(leadId);

    expect(mockActivityService.logUpdated).toHaveBeenCalledWith(
      'LEAD',
      leadId,
      tenantId,
      userId,
      expect.objectContaining({
        status: { from: 'IN_PROGRESS', to: 'CONVERTED' },
        convertedToDeal: 'deal-123',
      }),
    );

    expect(mockActivityService.logCreated).toHaveBeenCalledWith(
      'DEAL',
      'deal-123',
      tenantId,
      userId,
      expect.objectContaining({
        title: 'Deal - John Doe',
        value: '10000',
        convertedFromLead: leadId,
      }),
    );

    expect(mockEventEmitter.emit).toHaveBeenCalledWith(
      LEAD_EVENTS.CONVERTED,
      expect.any(LeadConvertedEvent),
    );

    const emittedEvent = mockEventEmitter.emit.mock.calls[0][1] as LeadConvertedEvent;
    expect(emittedEvent.leadId).toBe(leadId);
    expect(emittedEvent.dealId).toBe('deal-123');
    expect(emittedEvent.dealTitle).toBe('Deal - John Doe');
    expect(emittedEvent.dealValue).toBe('10000');
  });

  it('should throw error if lead is already converted', async () => {
    const tenantId = 'tenant-123';
    const userId = 'user-123';
    const leadId = 'lead-123';

    const convertedLead = {
      id: leadId,
      name: 'John Doe',
      status: 'CONVERTED',
      tenantId,
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    mockPrismaService.lead.findFirstOrThrow.mockResolvedValue(convertedLead);

    await expect(
      service.convertToDeal(
        leadId,
        {
          title: 'Deal - John Doe',
          value: '10000',
        },
        tenantId,
        userId,
      ),
    ).rejects.toThrow('Lead is already converted to a deal');
  });

  it('should use provided pipeline stage if specified', async () => {
    const tenantId = 'tenant-123';
    const userId = 'user-123';
    const leadId = 'lead-123';
    const customStageId = 'custom-stage-456';

    const existingLead = {
      id: leadId,
      name: 'Jane Doe',
      status: 'NEW',
      tenantId,
      ownerId: null,
      companyId: null,
      contactId: null,
      pipelineStageId: null,
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    const createdDeal = {
      id: 'deal-456',
      title: 'Custom Deal',
      value: '5000',
      status: 'QUALIFIED',
      tenantId,
      leadId,
      pipelineStageId: customStageId,
      ownerId: userId,
      createdAt: new Date(),
      updatedAt: new Date(),
    };

    const updatedLead = {
      ...existingLead,
      status: 'CONVERTED',
    };

    mockPrismaService.lead.findFirstOrThrow.mockResolvedValue(existingLead);
    mockPrismaService.deal.create.mockResolvedValue(createdDeal);
    mockPrismaService.deal.findUniqueOrThrow.mockResolvedValue(createdDeal);
    mockPrismaService.lead.updateMany.mockResolvedValue({ count: 1 });
    mockPrismaService.lead.findUniqueOrThrow.mockResolvedValue(updatedLead);

    await service.convertToDeal(
      leadId,
      {
        title: 'Custom Deal',
        value: '5000',
        pipelineStageId: customStageId,
      },
      tenantId,
      userId,
    );

    expect(mockPrismaService.deal.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        pipelineStageId: customStageId,
      }),
    }));
    expect(mockPrismaService.leadConversionEvent.create).toHaveBeenCalled();

    expect(mockPrismaService.pipeline.findFirst).not.toHaveBeenCalled();
  });
});
