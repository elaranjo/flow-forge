import { ForbiddenException, Injectable } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import type { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { ActivityService } from '../activity/activity.service';
import { LeadCreatedEvent, LeadUpdatedEvent, LeadDeletedEvent, LeadStatusChangedEvent, LeadConvertedEvent, LEAD_EVENTS } from './lead.events';
import {
  CreateLeadSchema,
  LeadIdSchema,
  LeadSchema,
  UpdateLeadParamsSchema,
  FilterLeadsSchema,
  BulkUpdateLeadsSchema,
} from './leads.dto';
import type {
  CreateLeadInput,
  Lead,
  LeadIdInput,
  UpdateLeadParamsInput,
  FilterLeadsInput,
  BulkUpdateLeadsInput,
} from './leads.dto';
import { createDealWithHistory } from '../deals/deal-lifecycle';
import { LeadAssignmentService } from './lead-assignment.service';

@Injectable()
export class LeadsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly activityService: ActivityService,
    private readonly eventEmitter: EventEmitter2,
    private readonly leadAssignmentService: LeadAssignmentService,
  ) {}

  async list(tenantId?: string | null): Promise<Lead[]> {
    const where = { ...(tenantId ? { tenantId } : {}), mergedIntoId: null } as Prisma.LeadWhereInput;
    const leads = await this.prisma.lead.findMany({
      where,
      orderBy: { createdAt: 'desc' },
    });
    return leads.map((lead) => LeadSchema.parse(lead));
  }

  async filter(filters: FilterLeadsInput, tenantId?: string | null): Promise<{ data: Lead[]; total: number }> {
    const parsed = FilterLeadsSchema.parse(filters);
    const { status, ownerId, search, company, createdAfter, createdBefore, minScore, maxScore, limit, offset } = parsed;

    const where: Prisma.LeadWhereInput = {
      ...(tenantId ? { tenantId } : {}),
      mergedIntoId: null,
      ...(status ? { status } : {}),
      ...(ownerId ? { ownerId } : {}),
      ...(company ? { company } : {}),
      ...(minScore !== undefined || maxScore !== undefined
        ? {
            score: {
              ...(minScore !== undefined ? { gte: minScore } : {}),
              ...(maxScore !== undefined ? { lte: maxScore } : {}),
            },
          }
        : {}),
      ...(createdAfter || createdBefore
        ? {
            createdAt: {
              ...(createdAfter ? { gte: createdAfter } : {}),
              ...(createdBefore ? { lte: createdBefore } : {}),
            },
          }
        : {}),
      ...(search
        ? {
            OR: [
              { name: { contains: search, mode: 'insensitive' } },
              { email: { contains: search, mode: 'insensitive' } },
              { company: { contains: search, mode: 'insensitive' } },
            ],
          }
        : {}),
    };

    const [data, total] = await Promise.all([
      this.prisma.lead.findMany({
        where,
        orderBy: { createdAt: 'desc' },
        take: limit,
        skip: offset,
      }),
      this.prisma.lead.count({ where }),
    ]);

    return {
      data: data.map((lead) => LeadSchema.parse(lead)),
      total,
    };
  }

  async get(params: LeadIdInput, tenantId?: string | null): Promise<Lead> {
    const { id } = LeadIdSchema.parse(params);
    let lead = await this.prisma.lead.findFirstOrThrow({
      where: { id, ...(tenantId ? { tenantId } : {}) } as Prisma.LeadWhereInput,
    });
    const visited = new Set<string>([lead.id]);
    while (lead.mergedIntoId && !visited.has(lead.mergedIntoId)) {
      visited.add(lead.mergedIntoId);
      lead = await this.prisma.lead.findFirstOrThrow({
        where: { id: lead.mergedIntoId, ...(tenantId ? { tenantId } : {}) } as Prisma.LeadWhereInput,
      });
    }
    return LeadSchema.parse(lead);
  }

  async create(data: CreateLeadInput, tenantId?: string | null, userId?: string): Promise<Lead> {
    const parsed = CreateLeadSchema.parse(data);
    if (tenantId && parsed.tenantId && parsed.tenantId !== tenantId) {
      throw new ForbiddenException('Um lead só pode ser criado no tenant autenticado.');
    }
    const resolvedTenantId = tenantId ?? parsed.tenantId;

    if (!resolvedTenantId) {
      throw new Error('Tenant id is required to create a lead.');
    }

    const { created, automaticallyAssigned } = await this.leadAssignmentService.runAtomically(async (tx) => {
      const assignment = await this.leadAssignmentService.resolveOwner(tx, resolvedTenantId, parsed.ownerId);
      const lead = await tx.lead.create({
        data: { ...parsed, ownerId: assignment.ownerId, tenantId: resolvedTenantId } as Prisma.LeadUncheckedCreateInput,
      });
      if (assignment.ownerId) {
        await tx.activityLog.create({
          data: { entityType: 'LEAD', entityId: lead.id, tenantId: resolvedTenantId, userId, action: assignment.automaticallyAssigned ? 'LEAD_AUTO_ASSIGNED' : 'LEAD_OWNER_ASSIGNED', metadata: { ownerId: assignment.ownerId, source: 'MANUAL_CREATE' } },
        });
      }
      return { created: lead, automaticallyAssigned: assignment.automaticallyAssigned };
    });

    await this.activityService.logCreated('LEAD', created.id, resolvedTenantId, userId, {
      name: created.name,
      email: created.email,
      status: created.status,
    });

    const lead = LeadSchema.parse(created);

    // Emit lead.created event for workflow triggers
    this.eventEmitter.emit(
      LEAD_EVENTS.CREATED,
      new LeadCreatedEvent(lead.id, resolvedTenantId, lead, userId),
    );

    return lead;
  }

  async update(params: UpdateLeadParamsInput, tenantId?: string | null, userId?: string): Promise<Lead> {
    const parsed = UpdateLeadParamsSchema.parse(params);
    const { id, data } = parsed;

    const where = ({ id, ...(tenantId ? { tenantId } : {}) } as Prisma.LeadWhereInput);

    const existing = await this.prisma.lead.findFirstOrThrow({ where: { ...where, mergedIntoId: null } });

    const updateData = data as Prisma.LeadUncheckedUpdateInput;
    const updated = await this.prisma.lead.update({
      where: { id },
      data: updateData,
    });

    const changes: Record<string, any> = {};
    if (data.status && data.status !== existing.status) {
      changes.status = { from: existing.status, to: data.status };
    }
    if (data.name && data.name !== existing.name) {
      changes.name = { from: existing.name, to: data.name };
    }
    if (data.email && data.email !== existing.email) {
      changes.email = { from: existing.email, to: data.email };
    }
    if (data.company && data.company !== existing.company) {
      changes.company = { from: existing.company, to: data.company };
    }
    if (data.ownerId && data.ownerId !== existing.ownerId) {
      changes.ownerId = { from: existing.ownerId, to: data.ownerId };
    }

    if (Object.keys(changes).length > 0 && tenantId) {
      await this.activityService.logUpdated('LEAD', id, tenantId, userId, changes);
    }

    const lead = LeadSchema.parse(updated);

    // Emit lead.updated event
    if (Object.keys(changes).length > 0 && tenantId) {
      this.eventEmitter.emit(
        LEAD_EVENTS.UPDATED,
        new LeadUpdatedEvent(id, tenantId, lead, changes, userId),
      );

      // Emit specific status change event if status changed
      if (changes.status) {
        this.eventEmitter.emit(
          LEAD_EVENTS.STATUS_CHANGED,
          new LeadStatusChangedEvent(
            id,
            tenantId,
            changes.status.from,
            changes.status.to,
            userId,
          ),
        );
      }
    }

    return lead;
  }

  async remove(params: LeadIdInput, tenantId?: string | null, userId?: string): Promise<Lead> {
    const { id } = LeadIdSchema.parse(params);

    const where = ({ id, ...(tenantId ? { tenantId } : {}) } as Prisma.LeadWhereInput);

    const existing = await this.prisma.lead.findFirstOrThrow({ where });
    if (existing.mergedIntoId) throw new Error('Merged leads are retained as history and cannot be deleted.');

    const removed = await this.prisma.lead.delete({ where: { id } });

    if (tenantId) {
      await this.activityService.logDeleted('LEAD', id, tenantId, userId);

      // Emit lead.deleted event
      this.eventEmitter.emit(
        LEAD_EVENTS.DELETED,
        new LeadDeletedEvent(id, tenantId, userId),
      );
    }

    return LeadSchema.parse(removed);
  }

  // Lead Scoring
  async calculateScore(leadId: string, tenantId?: string | null): Promise<number> {
    const where = ({ id: leadId, ...(tenantId ? { tenantId } : {}), mergedIntoId: null } as Prisma.LeadWhereInput);
    
    const lead = await this.prisma.lead.findFirstOrThrow({
      where,
      include: {
        deals: true,
        tasks: true,
        tags: true,
        notes: true,
      },
    });

    let score = 0;

    // +10 pontos se tem email
    if (lead.email) score += 10;

    // +10 pontos se tem empresa
    if (lead.company || lead.companyId) score += 10;

    // +5 pontos por deal associado
    score += lead.deals.length * 5;

    // +3 pontos por tarefa
    score += lead.tasks.length * 3;

    // +2 pontos por tag
    score += lead.tags.length * 2;

    // +1 ponto por nota
    score += lead.notes.length * 1;

    // +20 pontos se foi convertido
    if (lead.status === 'CONVERTED') score += 20;

    // +5 pontos se está em progresso
    if (lead.status === 'IN_PROGRESS') score += 5;

    return score;
  }

  async updateScore(leadId: string, tenantId?: string | null): Promise<Lead> {
    const score = await this.calculateScore(leadId, tenantId);
    
    const updated = await this.prisma.lead.update({
      where: { id: leadId },
      data: { score },
    });

    return LeadSchema.parse(updated);
  }

  async updateAllScores(tenantId: string): Promise<{ updated: number }> {
    const leads = await this.prisma.lead.findMany({
      where: { tenantId },
      select: { id: true },
    });

    let updated = 0;
    for (const lead of leads) {
      await this.updateScore(lead.id, tenantId);
      updated++;
    }

    return { updated };
  }

  async bulkUpdate(params: BulkUpdateLeadsInput, tenantId?: string | null, userId?: string): Promise<{ updated: number }> {
    const parsed = BulkUpdateLeadsSchema.parse(params);
    const { ids, data } = parsed;

    if (!tenantId) {
      throw new Error('Tenant id is required for bulk update.');
    }

    const updateData = data as Prisma.LeadUncheckedUpdateInput;
    const result = await this.prisma.lead.updateMany({
      where: {
        id: { in: ids },
        tenantId,
      },
      data: updateData,
    });

    for (const id of ids) {
      const changes: Record<string, any> = {};
      if (data.status) changes.status = { to: data.status };
      if (data.ownerId !== undefined) changes.ownerId = { to: data.ownerId };

      if (Object.keys(changes).length > 0) {
        await this.activityService.logUpdated('LEAD', id, tenantId, userId, changes);
      }
    }

    return { updated: result.count };
  }

  // Lead Conversion
  async convertToDeal(
    leadId: string,
    dealData: {
      title: string;
      value?: string;
      pipelineStageId?: string;
      expectedCloseAt?: Date | null;
      currencyCode?: string | null;
      forecastCategory?: 'PIPELINE' | 'BEST_CASE' | 'COMMIT';
    },
    tenantId?: string | null,
    userId?: string,
  ): Promise<{ lead: Lead; deal: any }> {
    const where = ({ id: leadId, ...(tenantId ? { tenantId } : {}) } as Prisma.LeadWhereInput);

    // Verify lead exists and belongs to tenant
    const lead = await this.prisma.lead.findFirstOrThrow({ where });

    // Verify lead is not already converted
    if (lead.status === 'CONVERTED') {
      throw new Error('Lead is already converted to a deal');
    }

    // Get default pipeline if no stage provided
    let pipelineStageId = dealData.pipelineStageId;
    if (!pipelineStageId && tenantId) {
      const defaultPipeline = await this.prisma.pipeline.findFirst({
        where: {
          tenantId,
          isDefault: true,
        },
        include: {
          stages: {
            orderBy: { order: 'asc' },
            take: 1,
          },
        },
      });

      if (defaultPipeline?.stages[0]) {
        pipelineStageId = defaultPipeline.stages[0].id;
      }
    }

    // Create deal
    const dealRef = await createDealWithHistory(this.prisma, {
        title: dealData.title,
        value: dealData.value || '0',
        status: 'QUALIFIED',
        tenantId: lead.tenantId,
        leadId: lead.id,
        companyId: lead.companyId,
        contactId: lead.contactId,
        ownerId: lead.ownerId || userId,
        pipelineStageId,
        expectedCloseAt: dealData.expectedCloseAt,
        currencyCode: dealData.currencyCode,
        forecastCategory: dealData.forecastCategory,
      }, userId, true);
    const deal = await this.prisma.deal.findUniqueOrThrow({ where: { id: dealRef.id } });

    // Update lead status to CONVERTED
    const updatedLead = await this.prisma.lead.findUniqueOrThrow({ where: { id: leadId } });

    const dealApi = { ...deal, value: deal.value.toString() };

    // Log activities
    if (tenantId) {
      await this.activityService.logUpdated('LEAD', leadId, tenantId, userId, {
        status: { from: lead.status, to: 'CONVERTED' },
        convertedToDeal: deal.id,
      });

      await this.activityService.logCreated('DEAL', deal.id, tenantId, userId, {
        title: deal.title,
        value: dealApi.value,
        convertedFromLead: leadId,
      });
    }

    // Emit lead.converted event
    this.eventEmitter.emit(
      LEAD_EVENTS.CONVERTED,
      new LeadConvertedEvent(
        leadId,
        deal.id,
        deal.title,
        dealApi.value,
        lead.tenantId,
        userId,
      ),
    );

    return {
      lead: LeadSchema.parse(updatedLead),
      deal: dealApi,
    };
  }
}
