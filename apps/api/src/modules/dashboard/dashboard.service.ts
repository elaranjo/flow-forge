import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import type { DashboardMetrics, DashboardPeriodInput, RecentActivity } from './dashboard.dto';

@Injectable()
export class DashboardService {
  constructor(private readonly prisma: PrismaService) {}

  async getMetrics(
    period: DashboardPeriodInput | undefined,
    tenantId: string | null,
  ): Promise<DashboardMetrics> {
    if (!tenantId) {
      throw new Error('Tenant ID is required');
    }

    const where = {
      tenantId,
      ...(period?.startDate || period?.endDate
        ? {
            createdAt: {
              ...(period.startDate ? { gte: new Date(period.startDate) } : {}),
              ...(period.endDate ? { lte: new Date(period.endDate) } : {}),
            },
          }
        : {}),
    };

    // Buscar métricas de leads
    const [totalLeads, newLeads, convertedLeads] = await Promise.all([
      this.prisma.lead.count({ where }),
      this.prisma.lead.count({
        where: {
          ...where,
          status: 'NEW',
        },
      }),
      this.prisma.lead.count({
        where: {
          ...where,
          status: 'CONVERTED',
        },
      }),
    ]);

    const conversionRate = totalLeads > 0 ? (convertedLeads / totalLeads) * 100 : 0;

    // Buscar métricas de deals
    const [totalDeals, wonDeals, lostDeals, qualifiedDeals] = await Promise.all([
      this.prisma.deal.count({ where }),
      this.prisma.deal.count({
        where: {
          ...where,
          status: 'WON',
        },
      }),
      this.prisma.deal.count({
        where: {
          ...where,
          status: 'LOST',
        },
      }),
      this.prisma.deal.count({
        where: {
          ...where,
          status: { in: ['QUALIFIED', 'PROPOSAL', 'NEGOTIATION'] },
        },
      }),
    ]);

    // Calcular valores totais de deals
    const [dealsByCurrency, wonDealsByCurrency] = await Promise.all([
      this.prisma.deal.groupBy({
        by: ['currencyCode'],
        where,
        _count: { _all: true },
        _sum: { value: true },
      }),
      this.prisma.deal.groupBy({
        by: ['currencyCode'],
        where: { ...where, status: 'WON' },
        _sum: { value: true },
      }),
    ]);
    const revenueByCurrency = dealsByCurrency.map((group) => ({
      currencyCode: group.currencyCode,
      totalValue: group.currencyCode ? group._sum.value?.toFixed(4) ?? '0.0000' : null,
      wonValue: group.currencyCode
        ? wonDealsByCurrency.find((won) => won.currencyCode === group.currencyCode)?._sum.value?.toFixed(4) ?? '0.0000'
        : null,
      count: group._count._all,
    }));
    const unambiguousRevenue = revenueByCurrency.length === 1 && revenueByCurrency[0].currencyCode !== null
      ? revenueByCurrency[0]
      : null;

    // Buscar métricas de companies
    const totalCompanies = await this.prisma.company.count({
      where: { tenantId },
    });

    // Buscar métricas de contacts
    const totalContacts = await this.prisma.contact.count({
      where: { tenantId },
    });

    // Buscar métricas de activities (usando modelo correto)
    const totalActivities = 0;
    const completedActivities = 0;
    const pendingActivities = 0;

    // Buscar métricas de tasks
    const [totalTasks, completedTasks, overdueTasks] = await Promise.all([
      this.prisma.task.count({ where }),
      this.prisma.task.count({
        where: {
          ...where,
          status: 'DONE',
        },
      }),
      this.prisma.task.count({
        where: {
          ...where,
          dueDate: { lt: new Date() },
          status: { not: 'DONE' },
        },
      }),
    ]);

    const pendingTasks = totalTasks - completedTasks;

    // Conversational metrics for inbox (especially relevant for ESSENTIAL plan dashboards)
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);

    const activeConversationWhere = {
      tenantId,
      status: { in: ['OPEN', 'PENDING'] as any },
    };

    const [
      totalActiveConversations,
      conversationsWithBot,
      conversationsWithHuman,
      newConversationsToday,
    ] = await Promise.all([
      this.prisma.conversation.count({ where: activeConversationWhere }),
      this.prisma.conversation.count({
        where: { tenantId, status: 'OPEN' as any },
      }),
      this.prisma.conversation.count({
        where: { tenantId, status: 'PENDING' as any },
      }),
      this.prisma.conversation.count({
        where: {
          tenantId,
          createdAt: { gte: todayStart },
        },
      }),
    ]);

    const latestMessages = await this.prisma.message.findMany({
      where: {
        tenantId,
        conversation: {
          tenantId,
          status: { in: ['OPEN', 'PENDING'] as any },
        },
      },
      orderBy: { createdAt: 'desc' },
      distinct: ['conversationId'],
      select: {
        conversationId: true,
        sender: true,
      },
    });

    const waitingForResponse = latestMessages.filter(
      (msg) => msg.sender === 'VISITOR',
    ).length;

    return {
      leads: {
        total: totalLeads,
        new: newLeads,
        converted: convertedLeads,
        conversionRate: Math.round(conversionRate * 100) / 100,
      },
      deals: {
        total: totalDeals,
        won: wonDeals,
        lost: lostDeals,
        inProgress: qualifiedDeals,
        totalValue: unambiguousRevenue?.totalValue ?? null,
        wonValue: unambiguousRevenue?.wonValue ?? null,
        currencyCode: unambiguousRevenue?.currencyCode ?? null,
        revenueByCurrency,
      },
      companies: {
        total: totalCompanies,
        active: totalCompanies, // Por enquanto, todas são ativas
      },
      contacts: {
        total: totalContacts,
      },
      activities: {
        total: totalActivities,
        completed: completedActivities,
        pending: pendingActivities,
      },
      tasks: {
        total: totalTasks,
        completed: completedTasks,
        overdue: overdueTasks,
        pending: pendingTasks,
      },
      conversations: {
        totalActive: totalActiveConversations,
        withBot: conversationsWithBot,
        withHuman: conversationsWithHuman,
        waitingForResponse,
        newToday: newConversationsToday,
      },
    };
  }

  async getRecentActivities(
    limit: number = 10,
    tenantId: string | null,
  ): Promise<RecentActivity[]> {
    if (!tenantId) {
      throw new Error('Tenant ID is required');
    }

    // Por enquanto retorna array vazio - implementar quando Activity estiver no schema
    return [];
  }
}
