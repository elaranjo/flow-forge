import { Injectable, Optional } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { CreateActivityLogDto, GetActivityLogsDto } from './activity.dto';
import { CustomerTimelineService } from './customer-timeline.service';

@Injectable()
export class ActivityService {
  constructor(private prisma: PrismaService, @Optional() private readonly timeline?: CustomerTimelineService) {}

  async getCustomerTimeline(params: Parameters<CustomerTimelineService['list']>[0]) {
    if (!this.timeline) throw new Error('Customer timeline service is unavailable');
    return this.timeline.list(params);
  }

  /**
   * Cria um log de atividade
   */
  async create(data: CreateActivityLogDto, tenantId: string) {
    const created = await this.prisma.activityLog.create({
      data: {
        ...data,
        tenantId,
      },
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
      },
    });
    const associations = this.timeline ? await this.resolveAssociations(data.entityType, data.entityId, tenantId) : null;
    if (associations && this.timeline) {
      await this.timeline?.record({
        tenantId,
        sourceType: 'ACTIVITY',
        sourceId: created.id,
        eventType: data.action,
        occurredAt: created.createdAt,
        actorUserId: data.userId,
        ...associations,
        metadata: data.metadata,
      });
    }
    return created;
  }

  private async resolveAssociations(entityType: string, entityId: string, tenantId: string) {
    if (entityType === 'CONTACT') {
      const contact = await this.prisma.contact.findFirst({ where: { id: entityId, tenantId }, select: { id: true, companyId: true } });
      return contact ? { contactId: contact.id, companyId: contact.companyId } : null;
    }
    if (entityType === 'COMPANY') {
      const company = await this.prisma.company.findFirst({ where: { id: entityId, tenantId }, select: { id: true } });
      return company ? { companyId: company.id } : null;
    }
    if (entityType === 'LEAD') {
      const lead = await this.prisma.lead.findFirst({ where: { id: entityId, tenantId }, select: { id: true, contactId: true, companyId: true } });
      return lead ? { leadId: lead.id, contactId: lead.contactId, companyId: lead.companyId } : null;
    }
    if (entityType === 'DEAL') {
      const deal = await this.prisma.deal.findFirst({ where: { id: entityId, tenantId }, select: { id: true, contactId: true, leadId: true, companyId: true } });
      return deal ? { dealId: deal.id, contactId: deal.contactId, leadId: deal.leadId, companyId: deal.companyId } : null;
    }
    return null;
  }

  /**
   * Busca logs de atividade com filtros
   */
  async findAll(filters: GetActivityLogsDto, tenantId: string) {
    const { entityType, entityId, userId, limit, offset } = filters;

    return this.prisma.activityLog.findMany({
      where: {
        tenantId,
        ...(entityType && { entityType }),
        ...(entityId && { entityId }),
        ...(userId && { userId }),
      },
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
      },
      orderBy: {
        createdAt: 'desc',
      },
      take: limit,
      skip: offset,
    });
  }

  /**
   * Busca logs de uma entidade específica
   */
  async findByEntity(
    entityType: string,
    entityId: string,
    tenantId: string,
    limit = 50,
  ) {
    if (entityType === 'LEAD') {
      const leadIds = new Set<string>([entityId]);
      let frontier = [entityId];
      while (frontier.length) {
        const mergedLeads = await this.prisma.lead.findMany({
          where: { tenantId, mergedIntoId: { in: frontier } },
          select: { id: true },
        });
        frontier = mergedLeads.map((lead) => lead.id).filter((id) => !leadIds.has(id));
        frontier.forEach((id) => leadIds.add(id));
      }
      const [logs, conversions] = await Promise.all([
        this.prisma.activityLog.findMany({
        where: { tenantId, entityType: 'LEAD', entityId: { in: [...leadIds] } },
        include: { user: { select: { id: true, name: true, email: true } } },
        orderBy: { createdAt: 'desc' },
        take: limit,
        }),
        this.prisma.leadConversionEvent.findMany({
          where: { tenantId, leadId: { in: [...leadIds] } },
          orderBy: { convertedAt: 'desc' },
          take: limit,
        }),
      ]);
      const actorIds = [...new Set(conversions.map((event) => event.actorUserId).filter((id): id is string => !!id))];
      const actors = actorIds.length
        ? await this.prisma.user.findMany({ where: { tenantId, id: { in: actorIds } }, select: { id: true, name: true, email: true } })
        : [];
      const actorsById = new Map(actors.map((actor) => [actor.id, actor]));
      return [
        ...logs,
        ...conversions.map((event) => ({
          id: `lead-conversion-${event.id.toString()}`,
          action: 'converted',
          entityId: event.leadId,
          entityType: 'LEAD' as const,
          tenantId,
          userId: event.actorUserId,
          user: event.actorUserId ? actorsById.get(event.actorUserId) ?? null : null,
          metadata: { dealId: event.dealId, historicalLeadId: event.leadId },
          createdAt: event.convertedAt,
        })),
      ].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime()).slice(0, limit);
    }
    return this.findAll(
      {
        entityType: entityType as any,
        entityId,
        limit,
        offset: 0,
      },
      tenantId,
    );
  }

  /**
   * Helper para registrar ações comuns
   */
  async logAction(
    action: string,
    entityType: string,
    entityId: string,
    tenantId: string,
    userId?: string,
    metadata?: Record<string, any>,
  ) {
    return this.create(
      {
        action,
        entityType: entityType as any,
        entityId,
        userId,
        metadata,
      },
      tenantId,
    );
  }

  /**
   * Helpers específicos para ações comuns
   */
  async logCreated(
    entityType: string,
    entityId: string,
    tenantId: string,
    userId?: string,
    metadata?: Record<string, any>,
  ) {
    return this.logAction('created', entityType, entityId, tenantId, userId, metadata);
  }

  async logUpdated(
    entityType: string,
    entityId: string,
    tenantId: string,
    userId?: string,
    changes?: Record<string, any>,
  ) {
    return this.logAction('updated', entityType, entityId, tenantId, userId, { changes });
  }

  async logDeleted(
    entityType: string,
    entityId: string,
    tenantId: string,
    userId?: string,
  ) {
    return this.logAction('deleted', entityType, entityId, tenantId, userId);
  }

  async logStatusChanged(
    entityType: string,
    entityId: string,
    tenantId: string,
    userId: string | undefined,
    fromStatus: string,
    toStatus: string,
  ) {
    return this.logAction('status_changed', entityType, entityId, tenantId, userId, {
      from: fromStatus,
      to: toStatus,
    });
  }

  async logAssigned(
    entityType: string,
    entityId: string,
    tenantId: string,
    userId: string | undefined,
    assigneeId: string,
  ) {
    return this.logAction('assigned', entityType, entityId, tenantId, userId, {
      assigneeId,
    });
  }

  async logCommented(
    entityType: string,
    entityId: string,
    tenantId: string,
    userId: string,
    comment: string,
  ) {
    return this.logAction('commented', entityType, entityId, tenantId, userId, {
      comment,
    });
  }
}
