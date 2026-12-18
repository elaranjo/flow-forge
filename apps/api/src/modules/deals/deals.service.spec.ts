import { Test, TestingModule } from '@nestjs/testing';
import { DealsService } from './deals.service';
import { PrismaService } from '../../prisma/prisma.service';
import { ActivityService } from '../activity/activity.service';
import { UserManagementService } from '../user-management/user-management.service';
import { MESSAGE_BROKER } from '../../messaging/messaging.constants';
import { CreateDealSchema, DealSchema } from './deals.dto';
import { EventEmitter2 } from '@nestjs/event-emitter';

describe('DealsService', () => {
  it('accepts only exact decimal-string inputs and serializes Prisma decimal values without float conversion', () => {
    expect(CreateDealSchema.parse({ title: 'Precision deal', value: '900719925474.1234', status: 'QUALIFIED' }).value)
      .toBe('900719925474.1234');
    expect(CreateDealSchema.safeParse({ title: 'Numeric deal', value: 0.1, status: 'QUALIFIED' }).success).toBe(false);
    const serialized = DealSchema.parse({
      id: 'deal-1', title: 'Precision deal', value: { toString: () => '900719925474.1234' },
      status: 'QUALIFIED', tenantId: 'tenant-1', createdAt: new Date(), updatedAt: new Date(),
    });
    expect(serialized.value).toBe('900719925474.1234');
  });

  let service: DealsService;
  let prisma: PrismaService;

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
    $transaction: jest.fn((callback: (tx: any) => unknown) => callback(mockPrismaService)),
    stageMovementHistory: { create: jest.fn() },
    dealOutcomeEvent: { create: jest.fn() },
    leadConversionEvent: { create: jest.fn() },
    pipelineStage: { findFirst: jest.fn().mockResolvedValue({ id: 'stage-1' }) },
  };

  const mockActivityService = {
    logCreated: jest.fn(),
    logUpdated: jest.fn(),
  };

  const mockUserManagementService = {};

  const mockMessageBroker = {
    publish: jest.fn(),
  };
  const mockEventEmitter = { emit: jest.fn() };

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        DealsService,
        { provide: PrismaService, useValue: mockPrismaService },
        { provide: ActivityService, useValue: mockActivityService },
        { provide: UserManagementService, useValue: mockUserManagementService },
        { provide: MESSAGE_BROKER, useValue: mockMessageBroker },
        { provide: EventEmitter2, useValue: mockEventEmitter },
      ],
    }).compile();

    service = module.get<DealsService>(DealsService);
    prisma = module.get<PrismaService>(PrismaService);
  });

  describe('convertLeadToDeal', () => {
    const input = {
      leadId: 'lead-1',
      title: 'New Deal',
      value: '1000',
    };

    it('should throw when the lead is already converted', async () => {
      mockPrismaService.lead.findFirstOrThrow.mockResolvedValue({
        id: 'lead-1',
        status: 'CONVERTED',
        ownerId: 'owner-1',
      });

      await expect(service.convertLeadToDeal(input, 'tenant-1', 'user-1')).rejects.toThrow(
        'Lead is already converted to a deal',
      );

      expect(mockPrismaService.deal.create).not.toHaveBeenCalled();
      expect(mockPrismaService.lead.updateMany).not.toHaveBeenCalled();
    });

    it('should create a deal and mark the lead converted when not already converted', async () => {
      mockPrismaService.lead.findFirstOrThrow.mockResolvedValue({
        id: 'lead-1',
        status: 'NEW',
        ownerId: 'owner-1',
      });
      mockPrismaService.deal.create.mockResolvedValue({
        id: 'deal-1',
        title: 'New Deal',
        value: '1000',
        status: 'QUALIFIED',
        leadId: 'lead-1',
        tenantId: 'tenant-1',
        pipelineStageId: null,
        ownerId: 'owner-1',
        createdAt: new Date(),
        updatedAt: new Date(),
        lead: { id: 'lead-1' },
        owner: { id: 'owner-1' },
        pipelineStage: null,
      });
      mockPrismaService.deal.findUniqueOrThrow.mockResolvedValue({
        id: 'deal-1', title: 'New Deal', value: '1000', status: 'QUALIFIED', leadId: 'lead-1', tenantId: 'tenant-1',
        pipelineStageId: null, ownerId: 'owner-1', createdAt: new Date(), updatedAt: new Date(),
      });
      mockPrismaService.lead.updateMany.mockResolvedValue({ count: 1 });
      mockPrismaService.lead.findUniqueOrThrow.mockResolvedValue({ id: 'lead-1', status: 'CONVERTED' });

      const result = await service.convertLeadToDeal(input, 'tenant-1', 'user-1');

      expect(mockPrismaService.deal.create).toHaveBeenCalled();
      expect(mockPrismaService.lead.updateMany).toHaveBeenCalledWith({
        where: { id: 'lead-1', tenantId: 'tenant-1', status: { not: 'CONVERTED' } },
        data: expect.objectContaining({ status: 'CONVERTED' }),
      });
      expect(mockPrismaService.leadConversionEvent.create).toHaveBeenCalledWith({
        data: { leadId: 'lead-1', tenantId: 'tenant-1', dealId: 'deal-1', actorUserId: 'user-1' },
      });
      expect(result).toBeDefined();
    });
  });
});
