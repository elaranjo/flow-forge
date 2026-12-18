import { Test, TestingModule } from '@nestjs/testing';
import { DashboardService } from './dashboard.service';
import { PrismaService } from '../../prisma/prisma.service';

describe('DashboardService', () => {
  let service: DashboardService;
  let prisma: any;

  beforeEach(async () => {
    const mockPrisma = {
      lead: {
        count: jest.fn(),
      },
      deal: {
        count: jest.fn(),
        groupBy: jest.fn(),
      },
      company: {
        count: jest.fn(),
      },
      contact: {
        count: jest.fn(),
      },
      task: {
        count: jest.fn(),
      },
      conversation: {
        count: jest.fn().mockResolvedValue(0),
      },
      message: {
        findMany: jest.fn().mockResolvedValue([]),
      },
      activityLog: {
        findMany: jest.fn(),
      },
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        DashboardService,
        { provide: PrismaService, useValue: mockPrisma },
      ],
    }).compile();

    service = module.get<DashboardService>(DashboardService);
    prisma = module.get(PrismaService);
  });

  describe('getMetrics', () => {
    it('should aggregate metrics and compute conversion rate', async () => {
      // Leads count: total, new, converted
      prisma.lead.count
        .mockResolvedValueOnce(100) // total
        .mockResolvedValueOnce(30)  // new
        .mockResolvedValueOnce(25); // converted

      // Deals count: total, won, lost, qualified
      prisma.deal.count
        .mockResolvedValueOnce(50)  // total
        .mockResolvedValueOnce(20)  // won
        .mockResolvedValueOnce(10)  // lost
        .mockResolvedValueOnce(20); // qualified

      // Deal aggregate values
      prisma.deal.groupBy
        .mockResolvedValueOnce([{ currencyCode: 'BRL', _count: { _all: 50 }, _sum: { value: { toFixed: () => '500000.0000' } } }])
        .mockResolvedValueOnce([{ currencyCode: 'BRL', _sum: { value: { toFixed: () => '200000.0000' } } }]);

      prisma.company.count.mockResolvedValue(40);
      prisma.contact.count.mockResolvedValue(150);

      // Tasks: total, completed, overdue
      prisma.task.count
        .mockResolvedValueOnce(30)
        .mockResolvedValueOnce(20)
        .mockResolvedValueOnce(5);

      const metrics = await service.getMetrics(undefined, 'tenant-1');

      expect(metrics.leads.total).toBe(100);
      expect(metrics.leads.conversionRate).toBe(25);
      expect(metrics.deals.wonValue).toBe('200000.0000');
      expect(metrics.companies.total).toBe(40);
      expect(metrics.contacts.total).toBe(150);
      expect(metrics.tasks.total).toBe(30);
    });

    it('should throw if tenantId is missing', async () => {
      await expect(service.getMetrics(undefined, null)).rejects.toThrow('Tenant ID is required');
    });
  });
});
