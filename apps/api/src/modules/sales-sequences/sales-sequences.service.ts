import { Inject, Injectable, Optional } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { Prisma } from '@prisma/client';
import { z } from 'zod';
import { PrismaService } from '../../prisma/prisma.service';
import { EmailMailboxService } from '../email-mailbox/email-mailbox.service';
import { eventBus } from '../../realtime/event-bus';
import { salesSequenceStateTotal } from '../../metrics/business-metrics';
import { TemporalOutboxService } from '../temporal-outbox/temporal-outbox.service';
import { EmailRecipientSuppressedError } from '../email-mailbox/email-mailbox.service';
import { getNextBusinessOpening } from './sales-sequence-schedule';
import { isProviderCapabilityEnabled } from '../provider-activation/provider-activation.utils';

const StepSchema = z.object({ id: z.string().min(1), delayMinutes: z.number().int().min(0).max(525600), subject: z.string().min(1).max(998), body: z.string().min(1) });
const DefinitionSchema = z.object({
  trigger: z.object({ event: z.enum(['MANUAL', 'LEAD_CREATED', 'DEAL_CREATED']) }).default({ event: 'MANUAL' }),
  steps: z.array(StepSchema).min(1).max(20),
});

@Injectable()
export class SalesSequencesService {
  private readonly temporalOutbox: TemporalOutboxService;

  constructor(
    private readonly prisma: PrismaService,
    private readonly mailboxes: EmailMailboxService,
    @Optional() @Inject(TemporalOutboxService) temporalOutbox?: TemporalOutboxService,
  ) {
    this.temporalOutbox = temporalOutbox ?? new TemporalOutboxService(prisma);
  }

  private async featureEnabled(tenantId: string): Promise<boolean> {
    const tenant = await this.prisma.tenant.findUnique({ where: { id: tenantId }, select: { salesWorkflowSettings: true } });
    return (tenant?.salesWorkflowSettings as Record<string, unknown> | null)?.salesSequencesEnabled === true;
  }

  private async sequenceActivationEnabled(tenantId: string, mailboxProvider?: string): Promise<boolean> {
    if (mailboxProvider === 'LOCAL') return true;
    const providers = mailboxProvider
      ? [mailboxProvider === 'GOOGLE' ? 'GMAIL' : mailboxProvider === 'MICROSOFT' ? 'MICROSOFT_365' : null]
      : ['GMAIL', 'MICROSOFT_365'];
    for (const provider of providers) {
      if (provider && await isProviderCapabilityEnabled(this.prisma, tenantId, provider as 'GMAIL' | 'MICROSOFT_365', 'sequencesEnabled')) return true;
    }
    return false;
  }

  private async signalRuns(transaction: Prisma.TransactionClient, params: {
    tenantId: string;
    sequenceId: string;
    runs: Array<{ temporalWorkflowId?: string | null }>;
    signalName: 'cancelSalesSequence' | 'pauseSalesSequence' | 'resumeSalesSequence';
    reason: string;
  }): Promise<void> {
    for (const run of params.runs.filter((candidate) => candidate.temporalWorkflowId)) {
      await this.temporalOutbox.enqueueSignalInTransaction(transaction, {
        tenantId: params.tenantId,
        workflowId: run.temporalWorkflowId!,
        signalName: params.signalName,
        idempotencyKey: `${params.tenantId}:${params.sequenceId}:${run.temporalWorkflowId}:${params.reason}:${params.signalName}`,
      });
    }
  }

  async list(tenantId: string) {
    return (this.prisma as any).salesSequence.findMany({ where: { tenantId }, include: { _count: { select: { executions: true } }, executions: { orderBy: { createdAt: 'desc' }, take: 10, select: { id: true, status: true, nextRunAt: true, stopReason: true, createdAt: true } } }, orderBy: { updatedAt: 'desc' } });
  }

  async create(params: { tenantId: string; userId: string; name: string; description?: string; definition: unknown }) {
    const definition = DefinitionSchema.parse(params.definition);
    return (this.prisma as any).salesSequence.create({ data: { tenantId: params.tenantId, createdById: params.userId, ownerId: params.userId, name: params.name, description: params.description, definition } });
  }

  async enrollForCreatedLead(params: { tenantId: string; leadId: string; ownerId?: string | null; userId?: string }) {
    await this.enrollForCrmEvent({ ...params, event: 'LEAD_CREATED', entityId: params.leadId, leadId: params.leadId });
  }

  async enrollForCreatedDeal(params: { tenantId: string; dealId: string; ownerId?: string | null; userId?: string }) {
    await this.enrollForCrmEvent({ ...params, event: 'DEAL_CREATED', entityId: params.dealId, dealId: params.dealId });
  }

  async stopForClosedDeal(params: { tenantId: string; dealId: string }) {
    const didQueue = await this.prisma.$transaction(async (transaction) => {
      const runs = await transaction.salesSequenceExecution.findMany({ where: { tenantId: params.tenantId, dealId: params.dealId, status: { in: ['QUEUED', 'RUNNING', 'PAUSED'] } }, select: { id: true, temporalWorkflowId: true } });
      if (!runs.length) return false;
      await transaction.salesSequenceExecution.updateMany({ where: { id: { in: runs.map((run) => run.id) }, status: { in: ['QUEUED', 'RUNNING', 'PAUSED'] } }, data: { status: 'CANCELLED', stopReason: 'DEAL_CLOSED', completedAt: new Date() } });
      await this.signalRuns(transaction, { tenantId: params.tenantId, sequenceId: params.dealId, runs, signalName: 'cancelSalesSequence', reason: 'deal-closed' });
      return true;
    });
    if (didQueue) void this.temporalOutbox.dispatchPending();
  }

  private async enrollForCrmEvent(params: { tenantId: string; event: 'LEAD_CREATED' | 'DEAL_CREATED'; entityId: string; leadId?: string; dealId?: string; ownerId?: string | null; userId?: string }) {
    if (!await this.featureEnabled(params.tenantId)) return;
    const candidates = await (this.prisma as any).salesSequence.findMany({ where: { tenantId: params.tenantId, status: 'ACTIVE' }, select: { id: true, ownerId: true, definition: true } });
    for (const sequence of candidates) {
      const definition = DefinitionSchema.parse(sequence.definition);
      if (definition.trigger.event !== params.event) continue;
      const userId = sequence.ownerId || params.ownerId || params.userId;
      if (!userId) continue;
      const mailbox = await (this.prisma as any).emailMailbox.findFirst({ where: { tenantId: params.tenantId, userId, syncStatus: 'ACTIVE', disconnectedAt: null }, select: { id: true } });
      if (!mailbox) continue;
      await this.enroll({
        tenantId: params.tenantId,
        userId,
        sequenceId: sequence.id,
        mailboxId: mailbox.id,
        idempotencyKey: `event:${params.event}:${params.entityId}`,
        ...(params.leadId ? { leadId: params.leadId } : {}),
        ...(params.dealId ? { dealId: params.dealId } : {}),
      });
    }
  }

  async updateStatus(params: { tenantId: string; sequenceId: string; status: 'ACTIVE' | 'PAUSED' | 'ARCHIVED' }) {
    if (params.status === 'ACTIVE' && (!await this.featureEnabled(params.tenantId) || !await this.sequenceActivationEnabled(params.tenantId))) throw new Error('Sales sequences are disabled for this tenant or no accepted email provider is enabled for sequences');
    const sequence = await (this.prisma as any).salesSequence.findFirst({ where: { id: params.sequenceId, tenantId: params.tenantId } });
    if (!sequence) throw new Error('Sequence not found');
    const signalName = params.status === 'PAUSED' ? 'pauseSalesSequence' : params.status === 'ARCHIVED' ? 'cancelSalesSequence' : 'resumeSalesSequence';
    const { updated, hasCommands } = await this.prisma.$transaction(async (transaction) => {
      const updated = await transaction.salesSequence.update({ where: { id: sequence.id }, data: { status: params.status } });
      const runs = await transaction.salesSequenceExecution.findMany({
        where: { tenantId: params.tenantId, sequenceId: sequence.id, status: { in: ['QUEUED', 'RUNNING', 'PAUSED'] }, temporalWorkflowId: { not: null } },
        select: { temporalWorkflowId: true },
      });
      if (runs.length) await this.signalRuns(transaction, { tenantId: params.tenantId, sequenceId: sequence.id, runs, signalName, reason: `sequence-${params.status.toLowerCase()}` });
      if (params.status === 'ARCHIVED') await transaction.salesSequenceExecution.updateMany({
        where: { tenantId: params.tenantId, sequenceId: sequence.id, status: { in: ['QUEUED', 'RUNNING', 'PAUSED'] } },
        data: { status: 'CANCELLED', stopReason: 'SEQUENCE_ARCHIVED', completedAt: new Date() },
      });
      return { updated, hasCommands: runs.length > 0 };
    });
    salesSequenceStateTotal.add(1, { state: params.status.toLowerCase() });
    if (hasCommands) void this.temporalOutbox.dispatchPending();
    return updated;
  }

  async enroll(params: { tenantId: string; userId: string; sequenceId: string; mailboxId: string; idempotencyKey: string; leadId?: string; dealId?: string; conversationId?: string }) {
    if (!await this.featureEnabled(params.tenantId)) throw new Error('Sales sequences are disabled for this tenant');
    const sequence = await (this.prisma as any).salesSequence.findFirst({ where: { id: params.sequenceId, tenantId: params.tenantId, status: 'ACTIVE' } });
    if (!sequence) throw new Error('Active sequence not found');
    const mailbox = await this.prisma.emailMailbox.findFirst({ where: { id: params.mailboxId, tenantId: params.tenantId, userId: params.userId, syncStatus: 'ACTIVE', disconnectedAt: null }, select: { id: true, provider: true } });
    if (!mailbox) throw new Error('Connect an active personal mailbox before enrollment');
    if (!await this.sequenceActivationEnabled(params.tenantId, mailbox.provider)) throw new Error('Sales sequences are not accepted and enabled for this email provider, tenant, and environment');
    const definition = DefinitionSchema.parse(sequence.definition);
    for (const [model, id] of [['lead', params.leadId], ['deal', params.dealId], ['conversation', params.conversationId]] as const) {
      if (id && !await (this.prisma as any)[model].findFirst({ where: { id, tenantId: params.tenantId }, select: { id: true } })) throw new Error(`${model} not found in tenant`);
    }
    const scopedIdempotencyKey = `${params.tenantId}:${params.userId}:${sequence.id}:${params.idempotencyKey}`;
    const proposedExecutionId = randomUUID();
    const workflowId = `sales-sequence-${proposedExecutionId}`;
    const execution = await this.prisma.$transaction(async (transaction) => {
      const row = await transaction.salesSequenceExecution.upsert({
        where: { idempotencyKey: scopedIdempotencyKey },
        create: {
          id: proposedExecutionId,
          tenantId: params.tenantId,
          sequenceId: sequence.id,
          status: 'QUEUED',
          ownerId: params.userId,
          mailboxId: mailbox.id,
          idempotencyKey: scopedIdempotencyKey,
          temporalWorkflowId: workflowId,
          leadId: params.leadId,
          dealId: params.dealId,
          conversationId: params.conversationId,
          currentStepId: null,
          nextRunAt: new Date(Date.now() + definition.steps[0].delayMinutes * 60_000),
        },
        update: {},
      });
      if (row.status === 'QUEUED') {
        const stableWorkflowId = row.temporalWorkflowId || `sales-sequence-${row.id}`;
        await this.temporalOutbox.enqueueStartInTransaction(transaction, {
          tenantId: params.tenantId,
          workflowId: stableWorkflowId,
          workflowType: 'salesSequenceWorkflow',
          taskQueue: process.env.TEMPORAL_TASK_QUEUE || 'flowforge-workflows',
          args: [{ executionId: row.id, steps: definition.steps }],
          idempotencyKey: `${scopedIdempotencyKey}:START`,
        });
        return { id: row.id, temporalWorkflowId: stableWorkflowId, status: row.status };
      }
      return { id: row.id, temporalWorkflowId: row.temporalWorkflowId, status: row.status };
    });
    if (execution.status === 'QUEUED') void this.temporalOutbox.dispatchPending();
    return { executionId: execution.id, workflowId: execution.temporalWorkflowId ?? '', status: execution.status };
  }

  async executeStep(executionId: string, stepId: string): Promise<{ status: 'SENT' | 'CANCELLED' | 'DEFERRED'; resumeAt?: string }> {
    const execution = await this.getExecutionForStep(executionId);
    if (!execution) throw new Error('Sequence execution is no longer active');
    const initialAvailability = this.executionAvailability(execution);
    if (initialAvailability === 'DEFERRED') return this.deferExecution(execution.id, new Date(Date.now() + 30_000));
    if (initialAvailability === 'CANCELLED') return this.stopExecution(execution.id, 'SEQUENCE_INACTIVE');
    const initialStopReason = this.stopReason(execution);
    if (initialStopReason) return this.stopExecution(execution.id, initialStopReason);
    const initialWindow = this.getSendWindow(execution);
    if (!initialWindow.isOpen) return this.deferExecution(execution.id, initialWindow.nextOpening);
    const definition = DefinitionSchema.parse(execution.sequence.definition);
    const stepIndex = definition.steps.findIndex((candidate) => candidate.id === stepId);
    const step = definition.steps[stepIndex];
    if (!step) throw new Error('Sequence step not found');
    const latest = await this.getExecutionForStep(executionId);
    if (!latest) throw new Error('Sequence execution is no longer active');
    const latestAvailability = this.executionAvailability(latest);
    if (latestAvailability === 'DEFERRED') return this.deferExecution(latest.id, new Date(Date.now() + 30_000));
    if (latestAvailability === 'CANCELLED') return this.stopExecution(latest.id, 'SEQUENCE_INACTIVE');
    const latestStopReason = this.stopReason(latest);
    if (latestStopReason) return this.stopExecution(latest.id, latestStopReason);
    if (latest.threadId && await (this.prisma as any).emailMessage.findFirst({
      where: { tenantId: latest.tenantId, threadId: latest.threadId, direction: 'INBOUND', receivedAt: { gt: latest.createdAt } },
      select: { id: true },
    })) return this.stopExecution(latest.id, 'REPLY_RECEIVED');
    const finalWindow = this.getSendWindow(latest);
    if (!finalWindow.isOpen) return this.deferExecution(latest.id, finalWindow.nextOpening);
    const latestContact = latest.lead?.contact || latest.deal?.contact || latest.deal?.lead?.contact;
    const to = latest.lead?.email || latest.deal?.lead?.email || latestContact?.email;
    if (!to) throw new Error('Sequence recipient has no email address');
    try {
      await this.mailboxes.send({ tenantId: latest.tenantId, userId: latest.ownerId, mailboxId: latest.mailboxId, to, subject: step.subject, textBody: step.body, leadId: latest.leadId ?? latest.deal?.leadId ?? undefined, dealId: latest.dealId ?? undefined, idempotencyKey: `sequence:${latest.id}:${step.id}` });
    } catch (error) {
      if (error instanceof EmailRecipientSuppressedError) return this.stopExecution(latest.id, 'OPT_OUT');
      await (this.prisma as any).salesSequenceExecution.updateMany({ where: { id: execution.id, status: 'RUNNING' }, data: { status: 'FAILED', stopReason: 'STEP_SEND_FAILED', completedAt: new Date() } });
      await (this.prisma as any).nextAction.upsert({
        where: { tenantId_sourceKey: { tenantId: execution.tenantId, sourceKey: `sequence-send-failure:${execution.id}:${step.id}` } },
        create: { tenantId: execution.tenantId, sourceKey: `sequence-send-failure:${execution.id}:${step.id}`, sourceType: 'SEQUENCE_REVIEW', sourceId: execution.id, leadId: execution.leadId ?? execution.deal?.leadId ?? null, dealId: execution.dealId, conversationId: execution.conversationId, assigneeId: execution.ownerId, title: 'Revisar etapa da sequência', description: error instanceof Error ? error.message : 'Falha ou estado incerto ao enviar e-mail da sequência.', priority: 80, priorityReason: { reason: 'sequence_send_failed' }, dueAt: new Date() },
        update: { status: 'OPEN', completedAt: null, dueAt: new Date() },
      });
      eventBus.emit('nextAction.updated', { eventType: 'nextAction.updated', tenantId: execution.tenantId, executionId: execution.id, sourceKey: `sequence-send-failure:${execution.id}:${step.id}` });
      throw error;
    }
    const nextStep = definition.steps[stepIndex + 1];
    await (this.prisma as any).salesSequenceExecution.update({ where: { id: execution.id }, data: { currentStepId: step.id, nextRunAt: nextStep ? new Date(Date.now() + nextStep.delayMinutes * 60_000) : null } });
    return { status: 'SENT' };
  }

  private getExecutionForStep(executionId: string): Promise<any> {
    return (this.prisma as any).salesSequenceExecution.findUnique({
      where: { id: executionId },
      include: { sequence: true, mailbox: true, tenant: true, lead: { include: { contact: true } }, deal: { include: { contact: true, lead: true } }, conversation: true },
    });
  }

  private stopReason(execution: any): string | null {
    if (execution.conversation?.controlMode === 'HUMAN' || execution.conversation?.status === 'CLOSED') return 'HUMAN_HANDOFF_OR_CLOSED';
    if (execution.deal?.status === 'WON' || execution.deal?.status === 'LOST') return 'DEAL_CLOSED';
    return null;
  }

  private executionAvailability(execution: any): 'READY' | 'DEFERRED' | 'CANCELLED' {
    if (execution.status === 'QUEUED' || execution.status === 'PAUSED' || execution.sequence?.status === 'PAUSED') return 'DEFERRED';
    return execution.status === 'RUNNING' && execution.sequence?.status === 'ACTIVE' ? 'READY' : 'CANCELLED';
  }

  private async stopExecution(executionId: string, reason: string): Promise<{ status: 'CANCELLED' }> {
    await (this.prisma as any).salesSequenceExecution.updateMany({
      where: { id: executionId, status: 'RUNNING' },
      data: { status: 'CANCELLED', stopReason: reason, completedAt: new Date() },
    });
    return { status: 'CANCELLED' };
  }

  private getSendWindow(execution: any): { isOpen: boolean; nextOpening: Date } {
    const timezone = execution.tenant?.reportingTimezone || 'America/Sao_Paulo';
    return getNextBusinessOpening(new Date(), timezone, execution.tenant?.businessHours);
  }

  private async deferExecution(executionId: string, resumeAt: Date): Promise<{ status: 'DEFERRED'; resumeAt: string }> {
    await (this.prisma as any).salesSequenceExecution.updateMany({
      where: { id: executionId, status: 'RUNNING' },
      data: { nextRunAt: resumeAt },
    });
    return { status: 'DEFERRED', resumeAt: resumeAt.toISOString() };
  }

  async finishExecution(executionId: string, status: 'COMPLETED' | 'CANCELLED'): Promise<void> {
    await (this.prisma as any).salesSequenceExecution.updateMany({ where: { id: executionId, status: 'RUNNING' }, data: { status, completedAt: new Date(), ...(status === 'CANCELLED' ? { stopReason: 'CANCELLED' } : {}) } });
  }
}
