import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { CreateAutomationSchema, UpdateAutomationSchema, AutomationSchema } from './automations.dto';
import type { CreateAutomationInput, UpdateAutomationInput, Automation } from './automations.dto';
import { updateDealWithHistory } from '../deals/deal-lifecycle';

function toAutomation(w: any): Automation {
  const def = (w.definition as Record<string, any>) || {};
  return {
    id: w.id,
    name: w.name,
    description: w.description ?? null,
    trigger: def.trigger || 'DEAL_CREATED',
    conditions: def.conditions ?? null,
    action: def.action || 'MOVE_TO_STAGE',
    actionData: def.actionData || {},
    enabled: w.status === 'ACTIVE',
    tenantId: w.tenantId,
    createdAt: w.createdAt,
    updatedAt: w.updatedAt,
  };
}

@Injectable()
export class AutomationsService {
  private readonly logger = new Logger(AutomationsService.name);

  constructor(private readonly prisma: PrismaService) {}

  async create(params: CreateAutomationInput, tenantId?: string | null): Promise<Automation> {
    const parsed = CreateAutomationSchema.parse(params);

    if (!tenantId) {
      throw new Error('Tenant id is required to create automation.');
    }

    const user = await this.prisma.user.findFirst({
      where: { tenantId },
      select: { id: true },
    });

    if (!user) {
      throw new Error('Tenant must have at least one user to create automations.');
    }

    const workflow = await this.prisma.workflow.create({
      data: {
        name: parsed.name,
        description: parsed.description || null,
        status: parsed.enabled ? 'ACTIVE' : 'INACTIVE',
        definition: {
          trigger: parsed.trigger,
          conditions: parsed.conditions || {},
          action: parsed.action,
          actionData: parsed.actionData,
        },
        tenantId,
        createdBy: user.id,
      },
    });

    this.logger.log(`Automation created: ${workflow.id} for tenant ${tenantId}`);
    return toAutomation(workflow);
  }

  async list(tenantId?: string | null): Promise<Automation[]> {
    const workflows = await this.prisma.workflow.findMany({
      where: tenantId ? { tenantId } : {},
      orderBy: { createdAt: 'desc' },
    });

    return workflows.map(toAutomation);
  }

  async getById(id: string, tenantId?: string | null): Promise<Automation> {
    const workflow = await this.prisma.workflow.findFirstOrThrow({
      where: {
        id,
        ...(tenantId ? { tenantId } : {}),
      },
    });

    return toAutomation(workflow);
  }

  async update(id: string, params: UpdateAutomationInput, tenantId?: string | null): Promise<Automation> {
    const parsed = UpdateAutomationSchema.parse(params);

    const existing = await this.prisma.workflow.findFirstOrThrow({
      where: {
        id,
        ...(tenantId ? { tenantId } : {}),
      },
    });

    const existingDef = (existing.definition as Record<string, any>) || {};
    const updatedDef = {
      trigger: parsed.trigger || existingDef.trigger || 'DEAL_CREATED',
      conditions: parsed.conditions !== undefined ? parsed.conditions : existingDef.conditions,
      action: parsed.action || existingDef.action || 'MOVE_TO_STAGE',
      actionData: parsed.actionData !== undefined ? parsed.actionData : existingDef.actionData,
    };

    const workflow = await this.prisma.workflow.update({
      where: { id },
      data: {
        name: parsed.name ?? existing.name,
        description: parsed.description !== undefined ? parsed.description : existing.description,
        status: parsed.enabled !== undefined ? (parsed.enabled ? 'ACTIVE' : 'INACTIVE') : existing.status,
        definition: updatedDef,
      },
    });

    this.logger.log(`Automation updated: ${id}`);
    return toAutomation(workflow);
  }

  async delete(id: string, tenantId?: string | null): Promise<Automation> {
    const workflow = await this.prisma.workflow.delete({
      where: { id },
    });

    this.logger.log(`Automation deleted: ${id}`);
    return toAutomation(workflow);
  }

  async executeAutomation(automationId: string, dealId: string, tenantId: string): Promise<void> {
    const automation = await this.getById(automationId, tenantId);

    if (!automation.enabled) {
      this.logger.log(`Automation ${automationId} is disabled, skipping execution`);
      return;
    }

    try {
      switch (automation.action) {
        case 'MOVE_TO_STAGE':
          await this.executeMoveToStage(dealId, automation.actionData);
          break;
        case 'CHANGE_STATUS':
          await this.executeChangeStatus(dealId, automation.actionData);
          break;
        case 'ASSIGN_OWNER':
          await this.executeAssignOwner(dealId, automation.actionData);
          break;
        case 'CREATE_TASK':
          await this.executeCreateTask(dealId, automation.actionData, tenantId);
          break;
        default:
          this.logger.warn(`Unknown automation action: ${automation.action}`);
      }
      this.logger.log(`Automation ${automationId} executed successfully for deal ${dealId}`);
    } catch (error) {
      this.logger.error(`Error executing automation ${automationId}`, error);
      throw error;
    }
  }

  private async executeMoveToStage(dealId: string, actionData: Record<string, any>): Promise<void> {
    const { pipelineStageId } = actionData;
    if (!pipelineStageId) {
      throw new Error('pipelineStageId is required for MOVE_TO_STAGE action');
    }

    await updateDealWithHistory(this.prisma, dealId, { pipelineStageId });
  }

  private async executeChangeStatus(dealId: string, actionData: Record<string, any>): Promise<void> {
    const { status } = actionData;
    if (!status) {
      throw new Error('status is required for CHANGE_STATUS action');
    }

    await updateDealWithHistory(this.prisma, dealId, { status });
  }

  private async executeAssignOwner(dealId: string, actionData: Record<string, any>): Promise<void> {
    const { ownerId } = actionData;
    if (!ownerId) {
      throw new Error('ownerId is required for ASSIGN_OWNER action');
    }

    await this.prisma.deal.update({
      where: { id: dealId },
      data: { ownerId },
    });
  }

  private async executeCreateTask(dealId: string, actionData: Record<string, any>, tenantId: string): Promise<void> {
    const { title, description, dueDate } = actionData;
    if (!title) {
      throw new Error('title is required for CREATE_TASK action');
    }

    await this.prisma.task.create({
      data: {
        title,
        description: description || null,
        dueDate: dueDate ? new Date(dueDate) : null,
        dealId,
        tenantId,
        status: 'TODO',
      },
    });
  }

  async triggerAutomations(trigger: string, dealId: string, tenantId: string): Promise<void> {
    const automations = await this.list(tenantId);
    const matching = automations.filter(
      (a) => a.trigger === trigger && a.enabled,
    );

    for (const automation of matching) {
      await this.executeAutomation(automation.id, dealId, tenantId);
    }
  }
}
