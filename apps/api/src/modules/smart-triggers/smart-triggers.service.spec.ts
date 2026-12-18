import { Test, TestingModule } from '@nestjs/testing';
import { SmartTriggersService } from './smart-triggers.service';
import { PrismaService } from '../../prisma/prisma.service';

describe('SmartTriggersService', () => {
  let service: SmartTriggersService;
  let prisma: any;

  beforeEach(async () => {
    prisma = {
      lead: {
        findUnique: jest.fn(),
        count: jest.fn(),
      },
      deal: {
        findMany: jest.fn(),
      },
      workflowExecutionLog: {
        count: jest.fn(),
      },
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        SmartTriggersService,
        { provide: PrismaService, useValue: prisma },
      ],
    }).compile();

    service = module.get<SmartTriggersService>(SmartTriggersService);
  });

  describe('scoreLeadAutomatically', () => {
    it('should calculate lead score and classify as hot if score >= 70', async () => {
      prisma.lead.findUnique.mockResolvedValue({
        id: 'lead-1',
        email: 'test@example.com',
        companyId: 'company-1',
        score: 50,
        status: 'IN_PROGRESS',
        createdAt: new Date(),
      });

      const result = await service.scoreLeadAutomatically({
        leadId: 'lead-1',
        tenantId: 'tenant-1',
      });

      expect(result.leadId).toBe('lead-1');
      expect(result.classification).toBe('hot');
      expect(result.score).toBeGreaterThanOrEqual(70);
      expect(result.factors.length).toBeGreaterThan(0);
    });

    it('should throw if lead is not found', async () => {
      prisma.lead.findUnique.mockResolvedValue(null);

      await expect(
        service.scoreLeadAutomatically({
          leadId: 'lead-none',
          tenantId: 'tenant-1',
        }),
      ).rejects.toThrow('Lead lead-none not found');
    });
  });

  describe('detectBehavioralTrigger', () => {
    it('should detect high_engagement when opens >= 3 and clicks >= 2', async () => {
      const now = new Date();
      const events = [
        { type: 'email_opened', timestamp: now },
        { type: 'email_opened', timestamp: now },
        { type: 'email_opened', timestamp: now },
        { type: 'link_clicked', timestamp: now },
        { type: 'link_clicked', timestamp: now },
      ];

      const result = await service.detectBehavioralTrigger({
        entityType: 'lead',
        entityId: 'lead-1',
        tenantId: 'tenant-1',
        events,
      });

      expect(result.triggered).toBe(true);
      expect(result.triggerType).toBe('high_engagement');
      expect(result.confidence).toBe(0.9);
    });

    it('should detect intent_signal when form is submitted', async () => {
      const now = new Date();
      const events = [{ type: 'form_submitted', timestamp: now }];

      const result = await service.detectBehavioralTrigger({
        entityType: 'lead',
        entityId: 'lead-1',
        tenantId: 'tenant-1',
        events,
      });

      expect(result.triggered).toBe(true);
      expect(result.triggerType).toBe('intent_signal');
      expect(result.confidence).toBe(0.95);
    });
  });

  describe('detectAnomalies', () => {
    it('should detect anomaly if lead conversion rate deviates significantly', async () => {
      // 100 leads, 0 converted -> 0% vs expected 15% -> deviation -100% (>30%)
      prisma.lead.count
        .mockResolvedValueOnce(100) // total
        .mockResolvedValueOnce(0); // converted

      const result = await service.detectAnomalies({
        metricType: 'lead_conversion',
        tenantId: 'tenant-1',
        timeWindow: 'week',
      });

      expect(result.anomalyDetected).toBe(true);
      expect(result.metricType).toBe('lead_conversion');
      expect(result.recommendations.length).toBeGreaterThan(0);
    });
  });
});
