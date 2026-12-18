import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { NotificationType } from '@prisma/client';
import { LLMProvider, BudgetStatus } from './cost-tracking.types';
import { NotificationsService } from '../notifications/notifications.service';

/**
 * Service for tracking LLM token usage and managing cost budgets.
 *
 * Features:
 * - Track token usage per provider/model
 * - Calculate costs based on provider pricing
 * - Monitor budget limits and trigger alerts
 * - Daily/monthly cost aggregation
 */
@Injectable()
export class CostTrackingService {
  private readonly logger = new Logger(CostTrackingService.name);

  // Pricing per 1M tokens (input/output) in USD
  // Source: Provider pricing pages (as of 2024)
  private readonly PRICING = {
    OPENAI: {
      'gpt-4': { input: 30, output: 60 },
      'gpt-4-turbo': { input: 10, output: 30 },
      'gpt-3.5-turbo': { input: 0.5, output: 1.5 },
      'gpt-4o': { input: 2.5, output: 10 },
      'gpt-4o-mini': { input: 0.15, output: 0.6 },
    },
    ANTHROPIC: {
      'claude-3-opus': { input: 15, output: 75 },
      'claude-3-sonnet': { input: 3, output: 15 },
      'claude-3-haiku': { input: 0.25, output: 1.25 },
      'claude-3.5-sonnet': { input: 3, output: 15 },
    },
    GOOGLE: {
      'gemini-pro': { input: 0.5, output: 1.5 },
      'gemini-ultra': { input: 1, output: 2 },
    },
    OLLAMA: {
      // Self-hosted - no cost
      default: { input: 0, output: 0 },
    },
    CUSTOM: {
      default: { input: 0, output: 0 },
    },
  };

  constructor(
    private readonly prisma: PrismaService,
    private readonly notificationsService: NotificationsService,
  ) {}

  /**
   * Track token usage and calculate cost.
   *
   * @param params - Token usage parameters
   * @returns TokenUsageLog record
   */
  async trackTokenUsage(params: {
    tenantId: string;
    agentId?: string;
    provider: LLMProvider;
    model: string;
    inputTokens: number;
    outputTokens: number;
    executionId?: string;
    metadata?: any;
  }): Promise<{ id: string; costUsd: number }> {
    const { tenantId, agentId, provider, model, inputTokens, outputTokens, executionId, metadata } = params;

    // Calculate cost
    const costUsd = this.calculateCost(provider, model, inputTokens, outputTokens);

    // Create usage log
    const usageLog = await this.prisma.tokenUsageLog.create({
      data: {
        tenantId,
        agentId,
        provider,
        model,
        inputTokens,
        outputTokens,
        totalTokens: inputTokens + outputTokens,
        costUsd,
        executionId,
        metadata,
      },
    });

    // Update current budget usage
    await this.updateBudgetUsage(tenantId, costUsd);

    this.logger.log(
      `Tracked usage: ${inputTokens + outputTokens} tokens, $${costUsd.toFixed(4)} (tenant: ${tenantId})`,
    );

    return { id: usageLog.id, costUsd };
  }

  /**
   * Calculate cost based on provider pricing.
   */
  private calculateCost(
    provider: LLMProvider,
    model: string,
    inputTokens: number,
    outputTokens: number,
  ): number {
    const providerPricing = this.PRICING[provider];
    if (!providerPricing) {
      this.logger.warn(`No pricing found for provider ${provider}, using $0`);
      return 0;
    }

    // Find exact model pricing or fall back to default
    const modelPricing = (providerPricing as Record<string, { input: number; output: number }>)[model] || (providerPricing as Record<string, { input: number; output: number }>)['default'];

    if (!modelPricing) {
      this.logger.warn(`No pricing found for ${provider}/${model}, using $0`);
      return 0;
    }

    // Calculate cost per 1M tokens
    const inputCost = (inputTokens / 1_000_000) * modelPricing.input;
    const outputCost = (outputTokens / 1_000_000) * modelPricing.output;

    return inputCost + outputCost;
  }

  /**
   * Update budget usage for the current period.
   */
  private async updateBudgetUsage(tenantId: string, additionalCost: number): Promise<void> {
    const now = new Date();

    // Find active budget for current period
    const activeBudget = await this.prisma.costBudget.findFirst({
      where: {
        tenantId,
        status: BudgetStatus.ACTIVE,
        periodStart: { lte: now },
        periodEnd: { gte: now },
      },
    });

    if (!activeBudget) {
      this.logger.debug(`No active budget found for tenant ${tenantId}`);
      return;
    }

    // Update usage
    const newUsedUsd = activeBudget.usedUsd + additionalCost;
    const usagePercent = newUsedUsd / activeBudget.limitUsd;

    // Update budget
    await this.prisma.costBudget.update({
      where: { id: activeBudget.id },
      data: {
        usedUsd: newUsedUsd,
        status:
          newUsedUsd >= activeBudget.limitUsd
            ? BudgetStatus.EXCEEDED
            : BudgetStatus.ACTIVE,
      },
    });

    // Check if alert threshold reached
    if (usagePercent >= activeBudget.alertAt && usagePercent < 1.0) {
      this.logger.warn(
        `Budget alert: tenant ${tenantId} reached ${(usagePercent * 100).toFixed(1)}% of budget`,
      );
      await this.notificationsService.createNotification({
        tenantId,
        type: NotificationType.JOB_FAILED,
        title: 'Alerta de limite de custo',
        message: `O tenant atingiu ${(usagePercent * 100).toFixed(1)}% do orçamento de custo definido.`,
        metadata: {
          budgetId: activeBudget.id,
          limitUsd: activeBudget.limitUsd,
          usedUsd: newUsedUsd,
          usagePercent,
        },
      });
    }

    // Check if budget exceeded
    if (newUsedUsd >= activeBudget.limitUsd) {
      this.logger.error(
        `Budget exceeded: tenant ${tenantId} used $${newUsedUsd.toFixed(2)} / $${activeBudget.limitUsd.toFixed(2)}`,
      );
      await this.notificationsService.createNotification({
        tenantId,
        type: NotificationType.JOB_FAILED,
        title: 'Limite de custo excedido',
        message: `Tenant excedeu o orçamento de custo: $${newUsedUsd.toFixed(2)} / $${activeBudget.limitUsd.toFixed(2)}.`,
        metadata: {
          budgetId: activeBudget.id,
          limitUsd: activeBudget.limitUsd,
          usedUsd: newUsedUsd,
        },
      });
    }
  }

  /**
   * Create a new budget for a tenant.
   */
  async createBudget(params: {
    tenantId: string;
    periodStart: Date;
    periodEnd: Date;
    limitUsd: number;
    alertAt?: number;
  }): Promise<{ id: string }> {
    const { tenantId, periodStart, periodEnd, limitUsd, alertAt = 0.8 } = params;

    const budget = await this.prisma.costBudget.create({
      data: {
        tenantId,
        periodStart,
        periodEnd,
        limitUsd,
        alertAt,
        status: BudgetStatus.ACTIVE,
      },
    });

    this.logger.log(
      `Created budget for tenant ${tenantId}: $${limitUsd} (${periodStart.toISOString()} - ${periodEnd.toISOString()})`,
    );

    return { id: budget.id };
  }

  /**
   * Get current budget status for a tenant.
   */
  async getBudgetStatus(tenantId: string): Promise<{
    hasBudget: boolean;
    limitUsd?: number;
    usedUsd?: number;
    remainingUsd?: number;
    usagePercent?: number;
    status?: BudgetStatus;
    periodEnd?: Date;
  }> {
    const now = new Date();

    const activeBudget = await this.prisma.costBudget.findFirst({
      where: {
        tenantId,
        periodStart: { lte: now },
        periodEnd: { gte: now },
      },
      orderBy: { periodStart: 'desc' },
    });

    if (!activeBudget) {
      return { hasBudget: false };
    }

    const remainingUsd = Math.max(0, activeBudget.limitUsd - activeBudget.usedUsd);
    const usagePercent = activeBudget.usedUsd / activeBudget.limitUsd;

    return {
      hasBudget: true,
      limitUsd: activeBudget.limitUsd,
      usedUsd: activeBudget.usedUsd,
      remainingUsd,
      usagePercent,
      status: activeBudget.status,
      periodEnd: activeBudget.periodEnd,
    };
  }

  /**
   * Get usage stats for a tenant within a date range.
   */
  async getUsageStats(params: {
    tenantId: string;
    startDate: Date;
    endDate: Date;
  }): Promise<{
    totalTokens: number;
    totalCostUsd: number;
    byProvider: Record<string, { tokens: number; cost: number }>;
    byAgent: Record<string, { tokens: number; cost: number }>;
  }> {
    const { tenantId, startDate, endDate } = params;

    const logs = await this.prisma.tokenUsageLog.findMany({
      where: {
        tenantId,
        createdAt: {
          gte: startDate,
          lte: endDate,
        },
      },
      select: {
        provider: true,
        agentId: true,
        totalTokens: true,
        costUsd: true,
      },
    });

    const byProvider: Record<string, { tokens: number; cost: number }> = {};
    const byAgent: Record<string, { tokens: number; cost: number }> = {};

    let totalTokens = 0;
    let totalCostUsd = 0;

    for (const log of logs) {
      totalTokens += log.totalTokens;
      totalCostUsd += log.costUsd;

      // By provider
      if (!byProvider[log.provider]) {
        byProvider[log.provider] = { tokens: 0, cost: 0 };
      }
      byProvider[log.provider].tokens += log.totalTokens;
      byProvider[log.provider].cost += log.costUsd;

      // By agent
      if (log.agentId) {
        if (!byAgent[log.agentId]) {
          byAgent[log.agentId] = { tokens: 0, cost: 0 };
        }
        byAgent[log.agentId].tokens += log.totalTokens;
        byAgent[log.agentId].cost += log.costUsd;
      }
    }

    return {
      totalTokens,
      totalCostUsd,
      byProvider,
      byAgent,
    };
  }

  /**
   * Pause a budget (admin function).
   */
  async pauseBudget(budgetId: string): Promise<void> {
    await this.prisma.costBudget.update({
      where: { id: budgetId },
      data: { status: BudgetStatus.PAUSED },
    });

    this.logger.log(`Paused budget ${budgetId}`);
  }

  /**
   * Resume a paused budget (admin function).
   */
  async resumeBudget(budgetId: string): Promise<void> {
    await this.prisma.costBudget.update({
      where: { id: budgetId },
      data: { status: BudgetStatus.ACTIVE },
    });

    this.logger.log(`Resumed budget ${budgetId}`);
  }
}
