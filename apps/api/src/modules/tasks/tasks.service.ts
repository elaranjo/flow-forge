import { Injectable, Optional } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import {
  CreateTaskSchema,
  TaskIdSchema,
  TaskSchema,
  UpdateTaskParamsSchema,
} from './tasks.dto';
import type {
  CreateTaskInput,
  Task,
  TaskIdInput,
  UpdateTaskParamsInput,
} from './tasks.dto';
import { CustomerTimelineService } from '../activity/customer-timeline.service';

@Injectable()
export class TasksService {
  constructor(private readonly prisma: PrismaService, @Optional() private readonly timeline?: CustomerTimelineService) {}

  async list(tenantId?: string | null): Promise<Task[]> {
    const where = tenantId ? { tenantId } : {};
    const tasks = await this.prisma.task.findMany({
      where,
      orderBy: { createdAt: 'desc' },
    });
    return tasks.map((task) => TaskSchema.parse(task));
  }

  async get(params: TaskIdInput, tenantId?: string | null): Promise<Task> {
    const { id } = TaskIdSchema.parse(params);
    const where = { id, ...(tenantId ? { tenantId } : {}) };
    const task = await this.prisma.task.findFirstOrThrow({ where });
    return TaskSchema.parse(task);
  }

  async create(data: CreateTaskInput, tenantId?: string | null, options?: { salesActionProposalId?: string }): Promise<Task> {
    const parsed = CreateTaskSchema.parse(data);
    const resolvedTenantId = tenantId ?? parsed.tenantId;

    if (!resolvedTenantId) {
      throw new Error('Tenant id is required to create a task.');
    }

    const createData: any = {
      title: parsed.title,
      description: parsed.description || null,
      status: parsed.status,
      assigneeId: parsed.assigneeId || null,
      dueDate: parsed.dueDate || null,
      tenantId: resolvedTenantId,
      ...(options?.salesActionProposalId ? { salesActionProposalId: options.salesActionProposalId } : {}),
    };

    // Add optional relations if provided
    if (parsed.leadId) createData.leadId = parsed.leadId;
    if (parsed.dealId) createData.dealId = parsed.dealId;
    if (parsed.pipelineStageId) createData.pipelineStageId = parsed.pipelineStageId;

    const created = await this.prisma.task.create({ data: createData });
    const associations = this.timeline ? await this.resolveTimelineAssociations(resolvedTenantId, created.leadId, created.dealId) : {};
    await this.timeline?.record({
      tenantId: resolvedTenantId,
      sourceType: 'TASK',
      sourceId: created.id,
      eventType: 'task_created',
      occurredAt: created.createdAt,
      ...associations,
      metadata: { title: created.title },
    });
    return TaskSchema.parse(created);
  }

  async createForSalesProposal(params: {
    tenantId: string;
    userId: string;
    proposalId: string;
    companyId: string;
    dealId: string;
    title: string;
    description: string | null;
    dueAt: Date | null;
  }): Promise<Task> {
    const existing = await this.prisma.task.findFirst({
      where: { tenantId: params.tenantId, salesActionProposalId: params.proposalId },
    });
    if (existing) return TaskSchema.parse(existing);
    const deal = await this.prisma.deal.findFirst({
      where: { id: params.dealId, tenantId: params.tenantId, companyId: params.companyId },
      select: { id: true },
    });
    if (!deal) throw new Error('Deal is not linked to this company in the tenant');
    try {
      return await this.create({
        title: params.title,
        description: params.description ?? undefined,
        status: 'TODO',
        assigneeId: params.userId,
        dueDate: params.dueAt,
        dealId: params.dealId,
      }, params.tenantId, { salesActionProposalId: params.proposalId });
    } catch (error) {
      const created = await this.prisma.task.findFirst({ where: { tenantId: params.tenantId, salesActionProposalId: params.proposalId } });
      if (created) return TaskSchema.parse(created);
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') throw new Error('A task for this sales proposal already exists but could not be retrieved.');
      throw error;
    }
  }

  async update(params: UpdateTaskParamsInput, tenantId?: string | null): Promise<Task> {
    const parsed = UpdateTaskParamsSchema.parse(params);
    const { id, data } = parsed;

    const where = { id, ...(tenantId ? { tenantId } : {}) };
    await this.prisma.task.findFirstOrThrow({ where });

    const updateData = data;
    const updated = await this.prisma.task.update({
      where: { id, ...(tenantId ? { tenantId } : {}) },
      data: updateData,
    });

    const updateTimeKey = updated.updatedAt.toISOString();
    const associations = this.timeline ? await this.resolveTimelineAssociations(updated.tenantId, updated.leadId, updated.dealId) : {};
    await this.timeline?.record({
      tenantId: updated.tenantId,
      sourceType: 'TASK_UPDATE',
      sourceId: `${updated.id}:${updateTimeKey}`,
      eventType: 'task_updated',
      occurredAt: updated.updatedAt,
      ...associations,
      metadata: { title: updated.title, status: updated.status },
    });

    return TaskSchema.parse(updated);
  }

  private async resolveTimelineAssociations(tenantId: string, leadId: string | null, dealId: string | null) {
    const [lead, deal] = await Promise.all([
      leadId ? this.prisma.lead.findFirst({ where: { id: leadId, tenantId }, select: { id: true, companyId: true, contactId: true } }) : null,
      dealId ? this.prisma.deal.findFirst({ where: { id: dealId, tenantId }, select: { id: true, companyId: true, contactId: true, leadId: true } }) : null,
    ]);
    const linkedLead = lead ?? (deal?.leadId ? await this.prisma.lead.findFirst({ where: { id: deal.leadId, tenantId }, select: { id: true, companyId: true, contactId: true } }) : null);
    return {
      leadId: lead?.id ?? deal?.leadId ?? null,
      dealId: deal?.id ?? null,
      contactId: deal?.contactId ?? linkedLead?.contactId ?? null,
      companyId: deal?.companyId ?? lead?.companyId ?? linkedLead?.companyId ?? null,
    };
  }

  async remove(params: TaskIdInput, tenantId?: string | null): Promise<Task> {
    const { id } = TaskIdSchema.parse(params);
    const where = { id, ...(tenantId ? { tenantId } : {}) };

    await this.prisma.task.findFirstOrThrow({ where });

    const removed = await this.prisma.task.delete({ where: { id, ...(tenantId ? { tenantId } : {}) } });
    return TaskSchema.parse(removed);
  }

  // SLA Tracking
  async checkSlaViolations(tenantId: string): Promise<{ violated: number; updated: number }> {
    const now = new Date();
    
    const tasks = await this.prisma.task.findMany({
      where: {
        tenantId,
        status: { not: 'DONE' },
        slaHours: { not: null },
      },
    });

    let violated = 0;
    let updated = 0;

    for (const task of tasks) {
      if (!task.slaHours) continue;

      const slaDeadline = new Date(task.createdAt);
      slaDeadline.setHours(slaDeadline.getHours() + task.slaHours);

      const isViolated = now > slaDeadline;

      if (isViolated && !task.slaViolated) {
        await this.prisma.task.update({
          where: { id: task.id },
          data: { slaViolated: true },
        });
        violated++;
        updated++;
      }
    }

    return { violated, updated };
  }

  async getOverdueTasks(tenantId: string) {
    const now = new Date();
    
    return this.prisma.task.findMany({
      where: {
        tenantId,
        status: { not: 'DONE' },
        OR: [
          { dueDate: { lt: now } },
          { slaViolated: true },
        ],
      },
      orderBy: { dueDate: 'asc' },
      include: {
        assignee: {
          select: { id: true, name: true, email: true },
        },
      },
    });
  }
}
