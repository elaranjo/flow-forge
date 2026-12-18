import { Test, TestingModule } from '@nestjs/testing';
import { CostTrackingService } from './cost-tracking.service';
import { PrismaService } from '../../prisma/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';
import { LLMProvider, BudgetStatus } from './cost-tracking.types';

describe('CostTrackingService', () => {
  let service: CostTrackingService;
  let prisma: any; // Use any to avoid type errors with new models

  // Mock data
  const mockTokenUsageLog = {
    id: 'log-123',
    tenantId: 'tenant-1',
    agentId: 'agent-1',
    provider: LLMProvider.OPENAI,
    model: 'gpt-4',
    inputTokens: 1000,
    outputTokens: 500,
    totalTokens: 1500,
    costUsd: 0.06,
    executionId: null,
    metadata: null,
    createdAt: new Date(),
  };

  const mockBudget = {
    id: 'budget-1',
    tenantId: 'tenant-1',
    periodStart: new Date('2024-01-01'),
    periodEnd: new Date('2024-01-31'),
    limitUsd: 100,
    usedUsd: 50,
    alertAt: 0.8,
    status: BudgetStatus.ACTIVE,
    createdAt: new Date(),
    updatedAt: new Date(),
  };

  // Mock PrismaService
  const mockPrismaService = {
    tokenUsageLog: {
      create: jest.fn().mockResolvedValue(mockTokenUsageLog),
      findMany: jest.fn().mockResolvedValue([mockTokenUsageLog]),
    },
    costBudget: {
      create: jest.fn().mockResolvedValue(mockBudget),
      findFirst: jest.fn().mockResolvedValue(mockBudget),
      update: jest.fn().mockResolvedValue({ ...mockBudget, usedUsd: 60 }),
    },
  };

  const mockNotificationsService = {
    createNotification: jest.fn().mockResolvedValue({ id: 'notification-1' }),
  };

  beforeEach(async () => {
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        CostTrackingService,
        {
          provide: PrismaService,
          useValue: mockPrismaService,
        },
        {
          provide: NotificationsService,
          useValue: mockNotificationsService,
        },
      ],
    }).compile();

    service = module.get<CostTrackingService>(CostTrackingService);
    prisma = module.get<PrismaService>(PrismaService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  // ───────────────────────────────────────────────────────────────────────────
  // Token Usage Tracking
  // ───────────────────────────────────────────────────────────────────────────

  describe('trackTokenUsage', () => {
    it('should track token usage and calculate cost for GPT-4', async () => {
      const result = await service.trackTokenUsage({
        tenantId: 'tenant-1',
        agentId: 'agent-1',
        provider: LLMProvider.OPENAI,
        model: 'gpt-4',
        inputTokens: 1000,
        outputTokens: 500,
      });

      expect(result.costUsd).toBeCloseTo(0.06, 4); // (1000/1M * $30) + (500/1M * $60)
      expect(prisma.tokenUsageLog.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          tenantId: 'tenant-1',
          agentId: 'agent-1',
          provider: LLMProvider.OPENAI,
          model: 'gpt-4',
          inputTokens: 1000,
          outputTokens: 500,
          totalTokens: 1500,
          costUsd: expect.any(Number),
        }),
      });
    });

    it('should track token usage for Claude models', async () => {
      const result = await service.trackTokenUsage({
        tenantId: 'tenant-1',
        provider: LLMProvider.ANTHROPIC,
        model: 'claude-3.5-sonnet',
        inputTokens: 2000,
        outputTokens: 1000,
      });

      // (2000/1M * $3) + (1000/1M * $15) = $0.006 + $0.015 = $0.021
      expect(result.costUsd).toBeCloseTo(0.021, 4);
    });

    it('should return $0 cost for Ollama (self-hosted)', async () => {
      const result = await service.trackTokenUsage({
        tenantId: 'tenant-1',
        provider: LLMProvider.OLLAMA,
        model: 'llama2',
        inputTokens: 10000,
        outputTokens: 5000,
      });

      expect(result.costUsd).toBe(0);
    });

    it('should handle unknown models gracefully', async () => {
      const result = await service.trackTokenUsage({
        tenantId: 'tenant-1',
        provider: LLMProvider.OPENAI,
        model: 'unknown-model',
        inputTokens: 1000,
        outputTokens: 500,
      });

      expect(result.costUsd).toBe(0);
    });
  });

  // ───────────────────────────────────────────────────────────────────────────
  // Budget Management
  // ───────────────────────────────────────────────────────────────────────────

  describe('createBudget', () => {
    it('should create a new budget', async () => {
      const result = await service.createBudget({
        tenantId: 'tenant-1',
        periodStart: new Date('2024-01-01'),
        periodEnd: new Date('2024-01-31'),
        limitUsd: 100,
      });

      expect(result.id).toBe('budget-1');
      expect(prisma.costBudget.create).toHaveBeenCalledWith({
        data: {
          tenantId: 'tenant-1',
          periodStart: new Date('2024-01-01'),
          periodEnd: new Date('2024-01-31'),
          limitUsd: 100,
          alertAt: 0.8, // Default
          status: BudgetStatus.ACTIVE,
        },
      });
    });

    it('should accept custom alert threshold', async () => {
      await service.createBudget({
        tenantId: 'tenant-1',
        periodStart: new Date('2024-01-01'),
        periodEnd: new Date('2024-01-31'),
        limitUsd: 100,
        alertAt: 0.9,
      });

      expect(prisma.costBudget.create).toHaveBeenCalledWith({
        data: expect.objectContaining({
          alertAt: 0.9,
        }),
      });
    });
  });

  describe('getBudgetStatus', () => {
    it('should return budget status for active budget', async () => {
      const status = await service.getBudgetStatus('tenant-1');

      expect(status.hasBudget).toBe(true);
      expect(status.limitUsd).toBe(100);
      expect(status.usedUsd).toBe(50);
      expect(status.remainingUsd).toBe(50);
      expect(status.usagePercent).toBe(0.5);
      expect(status.status).toBe(BudgetStatus.ACTIVE);
    });

    it('should return hasBudget=false when no budget exists', async () => {
      mockPrismaService.costBudget.findFirst.mockResolvedValueOnce(null);

      const status = await service.getBudgetStatus('tenant-no-budget');

      expect(status.hasBudget).toBe(false);
      expect(status.limitUsd).toBeUndefined();
    });

    it('should calculate remaining budget correctly when exceeded', async () => {
      mockPrismaService.costBudget.findFirst.mockResolvedValueOnce({
        ...mockBudget,
        usedUsd: 120,
      });

      const status = await service.getBudgetStatus('tenant-1');

      expect(status.remainingUsd).toBe(0); // Should not be negative
      expect(status.usagePercent).toBeGreaterThan(1);
    });
  });

  describe('pauseBudget / resumeBudget', () => {
    it('should pause a budget', async () => {
      await service.pauseBudget('budget-1');

      expect(prisma.costBudget.update).toHaveBeenCalledWith({
        where: { id: 'budget-1' },
        data: { status: BudgetStatus.PAUSED },
      });
    });

    it('should resume a paused budget', async () => {
      await service.resumeBudget('budget-1');

      expect(prisma.costBudget.update).toHaveBeenCalledWith({
        where: { id: 'budget-1' },
        data: { status: BudgetStatus.ACTIVE },
      });
    });
  });

  // ───────────────────────────────────────────────────────────────────────────
  // Usage Statistics
  // ───────────────────────────────────────────────────────────────────────────

  describe('getUsageStats', () => {
    it('should aggregate usage stats by provider and agent', async () => {
      mockPrismaService.tokenUsageLog.findMany.mockResolvedValueOnce([
        {
          provider: LLMProvider.OPENAI,
          agentId: 'agent-1',
          totalTokens: 1000,
          costUsd: 0.05,
        },
        {
          provider: LLMProvider.OPENAI,
          agentId: 'agent-1',
          totalTokens: 500,
          costUsd: 0.02,
        },
        {
          provider: LLMProvider.ANTHROPIC,
          agentId: 'agent-2',
          totalTokens: 2000,
          costUsd: 0.1,
        },
      ]);

      const stats = await service.getUsageStats({
        tenantId: 'tenant-1',
        startDate: new Date('2024-01-01'),
        endDate: new Date('2024-01-31'),
      });

      expect(stats.totalTokens).toBe(3500);
      expect(stats.totalCostUsd).toBeCloseTo(0.17, 2);

      expect(stats.byProvider[LLMProvider.OPENAI]).toEqual({
        tokens: 1500,
        cost: 0.07,
      });
      expect(stats.byProvider[LLMProvider.ANTHROPIC]).toEqual({
        tokens: 2000,
        cost: 0.1,
      });

      expect(stats.byAgent['agent-1']).toEqual({
        tokens: 1500,
        cost: 0.07,
      });
      expect(stats.byAgent['agent-2']).toEqual({
        tokens: 2000,
        cost: 0.1,
      });
    });

    it('should handle empty usage logs', async () => {
      mockPrismaService.tokenUsageLog.findMany.mockResolvedValueOnce([]);

      const stats = await service.getUsageStats({
        tenantId: 'tenant-1',
        startDate: new Date('2024-01-01'),
        endDate: new Date('2024-01-31'),
      });

      expect(stats.totalTokens).toBe(0);
      expect(stats.totalCostUsd).toBe(0);
      expect(Object.keys(stats.byProvider)).toHaveLength(0);
    });
  });

  // ───────────────────────────────────────────────────────────────────────────
  // Cost Calculation Edge Cases
  // ───────────────────────────────────────────────────────────────────────────

  describe('Cost Calculation', () => {
    it('should calculate cost for GPT-4o-mini correctly', async () => {
      const result = await service.trackTokenUsage({
        tenantId: 'tenant-1',
        provider: LLMProvider.OPENAI,
        model: 'gpt-4o-mini',
        inputTokens: 10000,
        outputTokens: 5000,
      });

      // (10000/1M * $0.15) + (5000/1M * $0.6) = $0.0015 + $0.003 = $0.0045
      expect(result.costUsd).toBeCloseTo(0.0045, 5);
    });

    it('should handle very large token counts', async () => {
      const result = await service.trackTokenUsage({
        tenantId: 'tenant-1',
        provider: LLMProvider.ANTHROPIC,
        model: 'claude-3-opus',
        inputTokens: 1000000, // 1M tokens
        outputTokens: 500000, // 500K tokens
      });

      // (1M/1M * $15) + (500K/1M * $75) = $15 + $37.5 = $52.5
      expect(result.costUsd).toBeCloseTo(52.5, 2);
    });
  });
});
