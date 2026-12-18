import { Test, TestingModule } from '@nestjs/testing';
import { ActivityService } from './activity.service';
import { PrismaService } from '../../prisma/prisma.service';

describe('ActivityService', () => {
  let service: ActivityService;
  let prisma: any;

  beforeEach(async () => {
    const mockPrisma = {
      activityLog: {
        create: jest.fn(),
        findMany: jest.fn(),
      },
      lead: { findMany: jest.fn() },
      leadConversionEvent: { findMany: jest.fn().mockResolvedValue([]) },
      user: { findMany: jest.fn().mockResolvedValue([]) },
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ActivityService,
        { provide: PrismaService, useValue: mockPrisma },
      ],
    }).compile();

    service = module.get<ActivityService>(ActivityService);
    prisma = module.get(PrismaService);
  });

  describe('create', () => {
    it('should create activity log associated with tenant', async () => {
      const mockLog = {
        id: 'act-1',
        action: 'UPDATE',
        entityType: 'LEAD',
        entityId: 'lead-1',
        tenantId: 'tenant-1',
        userId: 'user-1',
        createdAt: new Date(),
      };
      prisma.activityLog.create.mockResolvedValue(mockLog);

      const res = await service.create(
        {
          action: 'UPDATE',
          entityType: 'LEAD',
          entityId: 'lead-1',
          userId: 'user-1',
        },
        'tenant-1',
      );

      expect(res.id).toBe('act-1');
      expect(prisma.activityLog.create).toHaveBeenCalledWith(
        expect.objectContaining({
          data: expect.objectContaining({
            action: 'UPDATE',
            tenantId: 'tenant-1',
          }),
        }),
      );
    });
  });

  describe('findAll', () => {
    it('should find activity logs with filters and pagination', async () => {
      prisma.activityLog.findMany.mockResolvedValue([{ id: 'act-1' }]);

      const res = await service.findAll(
        {
          entityType: 'LEAD',
          entityId: 'lead-1',
          limit: 10,
          offset: 0,
        },
        'tenant-1',
      );

      expect(res).toHaveLength(1);
      expect(prisma.activityLog.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { tenantId: 'tenant-1', entityType: 'LEAD', entityId: 'lead-1' },
          take: 10,
          skip: 0,
        }),
      );
    });
  });

  describe('findByEntity for merged leads', () => {
    it('includes activity from every merged origin within the tenant', async () => {
      prisma.lead.findMany
        .mockResolvedValueOnce([{ id: 'source-1' }])
        .mockResolvedValueOnce([{ id: 'source-2' }])
        .mockResolvedValueOnce([]);
      prisma.activityLog.findMany.mockResolvedValue([{ id: 'activity-1', entityId: 'source-2', createdAt: new Date() }]);

      const result = await service.findByEntity('LEAD', 'target-1', 'tenant-1');

      expect(result).toHaveLength(1);
      expect(prisma.activityLog.findMany).toHaveBeenCalledWith(expect.objectContaining({
        where: { tenantId: 'tenant-1', entityType: 'LEAD', entityId: { in: ['target-1', 'source-1', 'source-2'] } },
      }));
    });
  });
});
