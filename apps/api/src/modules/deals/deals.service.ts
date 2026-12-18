import { Inject, Injectable, Logger, Optional } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import type { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { ActivityService } from '../activity/activity.service';
import { CustomerTimelineService } from '../activity/customer-timeline.service';
import { UserManagementService } from '../user-management/user-management.service';
import {
  CreateDealSchema,
  DealIdSchema,
  DealSchema,
  UpdateDealParamsSchema,
  FilterDealsSchema,
  BulkUpdateDealsSchema,
  ConvertLeadToDealSchema,
} from './deals.dto';
import type {
  CreateDealInput,
  Deal,
  DealIdInput,
  UpdateDealParamsInput,
  FilterDealsInput,
  BulkUpdateDealsInput,
  ConvertLeadToDealInput,
} from './deals.dto';
import type { MessageBroker } from '@flowforge/messaging';
import { MESSAGE_BROKER } from '../../messaging/messaging.constants';
import { AUTOMATION_TRIGGER_TOPIC, type AutomationTriggerEvent } from '../automations/automation.events';
import { bulkUpdateDealsWithHistory, createDealWithHistory, updateDealWithHistory } from './deal-lifecycle';

@Injectable()
export class DealsService {
  private readonly logger = new Logger(DealsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly activityService: ActivityService,
    private readonly userManagementService: UserManagementService,
    @Inject(MESSAGE_BROKER) private readonly messageBroker: MessageBroker,
    @Optional() private readonly eventEmitter?: EventEmitter2,
    @Optional() private readonly timeline?: CustomerTimelineService,
  ) {}

  async list(tenantId?: string | null): Promise<Deal[]> {
    const where = (tenantId ? { tenantId } : {}) as Prisma.DealWhereInput;
    const deals = await this.prisma.deal.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      include: {
        lead: true,
        owner: true,
        pipelineStage: true,
      },
    });
    return deals.map((deal) => DealSchema.parse(deal));
  }

  async filter(filters: FilterDealsInput, tenantId?: string | null): Promise<{ data: Deal[]; total: number }> {
    const parsed = FilterDealsSchema.parse(filters);
    const { status, ownerId, minValue, maxValue, pipelineStageId, leadId, companyId, contactId, search, createdAfter, createdBefore, limit, offset } = parsed;

    const where: Prisma.DealWhereInput = {
      ...(tenantId ? { tenantId } : {}),
      ...(status ? { status } : {}),
      ...(ownerId ? { ownerId } : {}),
      ...(pipelineStageId ? { pipelineStageId } : {}),
      ...(leadId ? { leadId } : {}),
      ...(companyId ? { companyId } : {}),
      ...(contactId ? { contactId } : {}),
      ...(minValue !== undefined || maxValue !== undefined
        ? {
            value: {
              ...(minValue !== undefined ? { gte: minValue } : {}),
              ...(maxValue !== undefined ? { lte: maxValue } : {}),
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
              { title: { contains: search, mode: 'insensitive' } },
              { lead: { name: { contains: search, mode: 'insensitive' } } },
            ],
          }
        : {}),
    };

    const [data, total] = await Promise.all([
      this.prisma.deal.findMany({
        where,
        include: {
          lead: true,
          owner: true,
          pipelineStage: true,
        },
        orderBy: { createdAt: 'desc' },
        take: limit,
        skip: offset,
      }),
      this.prisma.deal.count({ where }),
    ]);

    return {
      data: data.map((deal) => DealSchema.parse(deal)),
      total,
    };
  }

  async get(params: DealIdInput, tenantId?: string | null): Promise<Deal> {
    const { id } = DealIdSchema.parse(params);
    const where = ({ id, ...(tenantId ? { tenantId } : {}) } as Prisma.DealWhereInput);
    const deal = await this.prisma.deal.findFirstOrThrow({
      where,
      include: {
        lead: true,
        owner: true,
        pipelineStage: true,
      },
    });
    return DealSchema.parse(deal);
  }

  async create(data: CreateDealInput, tenantId?: string | null, userId?: string): Promise<Deal> {
    const parsed = CreateDealSchema.parse(data);
    const resolvedTenantId = parsed.tenantId ?? tenantId;

    if (!resolvedTenantId) {
      throw new Error('Tenant id is required to create a deal.');
    }

    const createData = {
      ...parsed,
      tenantId: resolvedTenantId,
    } as Prisma.DealUncheckedCreateInput;

    const createdRef = await createDealWithHistory(this.prisma, createData, userId);
    const created = await this.prisma.deal.findUniqueOrThrow({
      where: { id: createdRef.id },
      include: {
        lead: true,
        owner: true,
        pipelineStage: true,
      },
    });

    await this.activityService.logCreated('DEAL', created.id, resolvedTenantId, userId, {
      title: created.title,
      value: created.value.toString(),
      status: created.status,
    });
    await this.timeline?.recordDealHistory(resolvedTenantId, created.id);

    await this.emitAutomationTrigger('DEAL_CREATED', created.id, resolvedTenantId);
    this.eventEmitter?.emit('deal.created', { tenantId: resolvedTenantId, dealId: created.id, ownerId: created.ownerId, userId });
    return DealSchema.parse(created);
  }

  async update(params: UpdateDealParamsInput, tenantId?: string | null, userId?: string): Promise<Deal> {
    const parsed = UpdateDealParamsSchema.parse(params);
    const { id, data } = parsed;

    const where = ({ id, ...(tenantId ? { tenantId } : {}) } as Prisma.DealWhereInput);
    const existing = await this.prisma.deal.findFirstOrThrow({ where });

    const updateData = data as Prisma.DealUncheckedUpdateInput;
    await updateDealWithHistory(this.prisma, id, updateData, userId);
    const updated = await this.prisma.deal.findFirstOrThrow({
      where,
      include: {
        lead: true,
        owner: true,
        pipelineStage: true,
      },
    });

    const changes: Record<string, any> = {};
    if (data.status && data.status !== existing.status) {
      changes.status = { from: existing.status, to: data.status };
    }
    if (data.title && data.title !== existing.title) {
      changes.title = { from: existing.title, to: data.title };
    }
    if (data.value !== undefined && data.value !== existing.value.toString()) {
      changes.value = { from: existing.value.toString(), to: data.value };
    }
    if (data.ownerId && data.ownerId !== existing.ownerId) {
      changes.ownerId = { from: existing.ownerId, to: data.ownerId };
    }
    if (data.pipelineStageId && data.pipelineStageId !== existing.pipelineStageId) {
      changes.pipelineStageId = { from: existing.pipelineStageId, to: data.pipelineStageId };
    }

    if (Object.keys(changes).length > 0 && tenantId) {
      await this.activityService.logUpdated('DEAL', id, tenantId, userId, changes);
      await this.emitAutomationEventsForDealUpdate(changes, id, tenantId);
      if (changes.status) this.eventEmitter?.emit('deal.updated', { tenantId, dealId: id, ownerId: updated.ownerId, userId, status: updated.status });

      // Record stage movement and assign to group
      if (data.pipelineStageId && data.pipelineStageId !== existing.pipelineStageId) {
        await this.handleStageMovement(
          id,
          existing.pipelineStageId,
          data.pipelineStageId,
          userId,
          tenantId,
        );
      }
    }
    if (tenantId && Object.keys(changes).length > 0) await this.timeline?.recordDealHistory(tenantId, id);

    return DealSchema.parse(updated);
  }

  async remove(params: DealIdInput, tenantId?: string | null, userId?: string): Promise<Deal> {
    const { id } = DealIdSchema.parse(params);
    const where = ({ id, ...(tenantId ? { tenantId } : {}) } as Prisma.DealWhereInput);

    await this.prisma.deal.findFirstOrThrow({ where });

    const removed = await this.prisma.deal.delete({
      where: { id },
      include: {
        lead: true,
        owner: true,
        pipelineStage: true,
      },
    });

    if (tenantId) {
      await this.activityService.logDeleted('DEAL', id, tenantId, userId);
    }

    return DealSchema.parse(removed);
  }

  async bulkUpdate(params: BulkUpdateDealsInput, tenantId?: string | null, userId?: string): Promise<{ updated: number }> {
    const parsed = BulkUpdateDealsSchema.parse(params);
    const { ids, data } = parsed;

    if (!tenantId) {
      throw new Error('Tenant id is required for bulk update.');
    }

    const updateData = data as Prisma.DealUncheckedUpdateInput;
    const updatedCount = await bulkUpdateDealsWithHistory(this.prisma, ids, tenantId, updateData, userId);

    for (const id of ids) {
      const changes: Record<string, any> = {};
      if (data.status) changes.status = { to: data.status };
      if (data.ownerId !== undefined) changes.ownerId = { to: data.ownerId };
      if (data.pipelineStageId !== undefined) changes.pipelineStageId = { to: data.pipelineStageId };

      if (Object.keys(changes).length > 0) {
        await this.activityService.logUpdated('DEAL', id, tenantId, userId, changes);
        await this.timeline?.recordDealHistory(tenantId, id);
      }
    }

    return { updated: updatedCount };
  }

  async convertLeadToDeal(params: ConvertLeadToDealInput, tenantId?: string | null, userId?: string): Promise<Deal> {
    const parsed = ConvertLeadToDealSchema.parse(params);
    const { leadId, title, value, pipelineStageId, expectedCloseAt, currencyCode, forecastCategory } = parsed;

    if (!tenantId) {
      throw new Error('Tenant id is required for conversion.');
    }

    const lead = await this.prisma.lead.findFirstOrThrow({
      where: { id: leadId, tenantId },
    });

    if (lead.status === 'CONVERTED') {
      throw new Error('Lead is already converted to a deal');
    }

    const dealRef = await createDealWithHistory(this.prisma, {
        title,
        value,
        status: 'QUALIFIED',
        leadId,
        tenantId,
        pipelineStageId,
        ownerId: lead.ownerId,
        expectedCloseAt,
        currencyCode,
        forecastCategory,
      }, userId, true);
    const deal = await this.prisma.deal.findUniqueOrThrow({
      where: { id: dealRef.id },
      include: {
        lead: true,
        owner: true,
        pipelineStage: true,
      },
    });

    await this.activityService.logCreated('DEAL', deal.id, tenantId, userId, {
      title: deal.title,
      value: deal.value.toString(),
      status: deal.status,
      convertedFromLead: leadId,
    });
    await this.timeline?.recordDealHistory(tenantId, deal.id);

    await this.activityService.logUpdated('LEAD', leadId, tenantId, userId, {
      status: { from: lead.status, to: 'CONVERTED' },
    });

    await Promise.all([
      this.emitAutomationTrigger('DEAL_CREATED', deal.id, tenantId),
      this.emitAutomationTrigger('LEAD_CONVERTED', deal.id, tenantId),
    ]);
    this.eventEmitter?.emit('deal.created', { tenantId, dealId: deal.id, ownerId: deal.ownerId, userId });

    return DealSchema.parse(deal);
  }

  private async emitAutomationTrigger(
    trigger: AutomationTriggerEvent['trigger'],
    dealId: string,
    tenantId: string,
  ): Promise<void> {
    await this.messageBroker.publish<AutomationTriggerEvent>(
      AUTOMATION_TRIGGER_TOPIC,
      { trigger, dealId, tenantId },
      { tenantId, correlationId: dealId },
    );
  }

  private async emitAutomationEventsForDealUpdate(
    changes: Record<string, any>,
    dealId: string,
    tenantId: string,
  ): Promise<void> {
    const events: Promise<void>[] = [];

    if (changes.status) {
      events.push(this.emitAutomationTrigger('DEAL_STATUS_CHANGED', dealId, tenantId));
    }
    if (changes.value) {
      events.push(this.emitAutomationTrigger('DEAL_VALUE_CHANGED', dealId, tenantId));
    }
    if (changes.ownerId) {
      events.push(this.emitAutomationTrigger('DEAL_OWNER_CHANGED', dealId, tenantId));
    }

    await Promise.all(events);
  }

  private async handleStageMovement(
    dealId: string,
    fromStageId: string | null,
    toStageId: string,
    movedByUserId: string | undefined,
    tenantId: string,
  ): Promise<void> {
    try {
      // Get groups responsible for the new stage
      const groups = await this.userManagementService.getGroupsForStage(toStageId);

      // Assign deal to the first group responsible for the stage
      if (groups.length > 0) {
        await this.userManagementService.assignDealToGroup(dealId, groups[0].id);

        // Emit notification event for the group
        await this.messageBroker.publish(
          'deal.stage.changed',
          {
            dealId,
            toStageId,
            fromStageId,
            groupId: groups[0].id,
            tenantId,
          },
          { tenantId, correlationId: dealId },
        );
      }
    } catch (error) {
      // Log error but don't fail the deal update
      this.logger.error('Error handling stage movement', error instanceof Error ? error.stack : String(error));
    }
  }
}
