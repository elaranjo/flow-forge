import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { WorkflowValidator } from './workflow.validator';
import { WorkflowExecutor } from './workflow.executor';
import { NotificationEmailService } from '../notifications/notification-email.service';
import type { WorkflowDefinition, WorkflowExecutionInput } from './workflow-dsl.schema';

interface RetryFailedAttemptError extends Error {
  attemptNumber: number;
  retriesLeft: number;
}

async function pRetry<T>(
  operation: () => Promise<T>,
  options: {
    retries: number;
    minTimeout: number;
    maxTimeout: number;
    onFailedAttempt?: (error: RetryFailedAttemptError) => void;
  },
): Promise<T> {
  let attempt = 0;
  while (true) {
    attempt += 1;
    try {
      return await operation();
    } catch (err) {
      const retriesLeft = options.retries - (attempt - 1);
      const baseError = err instanceof Error ? err : new Error(String(err));
      const attemptError = Object.assign(baseError, { attemptNumber: attempt, retriesLeft });
      options.onFailedAttempt?.(attemptError);
      if (retriesLeft <= 0) {
        throw attemptError;
      }
      const delay = Math.min(options.minTimeout * Math.pow(2, attempt - 1), options.maxTimeout);
      await new Promise((resolve) => setTimeout(resolve, delay));
    }
  }
}
import { normalizeDefinitionForBackend } from './workflow-type-mapper';
import { workflowTemplatesCatalog } from './workflow-templates.catalog';
import { TemporalOutboxService } from '../temporal-outbox/temporal-outbox.service';

@Injectable()
export class WorkflowsService {
  private readonly logger = new Logger(WorkflowsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly validator: WorkflowValidator,
    private readonly executor: WorkflowExecutor,
    private readonly emailService: NotificationEmailService,
    private readonly temporalOutbox: TemporalOutboxService,
  ) { }

  async startLeadWorkflow(
    leadId: string,
    _tenantId?: string | null,
  ): Promise<{ workflowId: string; status: 'QUEUED' }> {
    if (!_tenantId) throw new Error('Tenant required to enqueue a workflow');
    const workflowId = `leadWelcomeSequence-${_tenantId}-${leadId}`;
    await this.temporalOutbox.enqueueStart({
      tenantId: _tenantId,
      workflowId,
      workflowType: 'leadWelcomeSequence',
      taskQueue: process.env.TEMPORAL_TASK_QUEUE || 'flowforge-workflows',
      args: [{ leadId }],
      idempotencyKey: `${_tenantId}:${leadId}:lead-welcome:START`,
    });
    return { workflowId, status: 'QUEUED' as const };
  }

  async getWorkflowStatus(
    workflowId: string,
    _tenantId?: string | null,
  ): Promise<{ status: string }> {
    if (!_tenantId) return { status: 'unknown' };
    const command = await this.prisma.temporalCommand.findFirst({
      where: { workflowId, tenantId: _tenantId },
      orderBy: { sequence: 'desc' },
      select: { status: true },
    });
    return { status: command?.status ?? 'unknown' };
  }

  // CRUD Operations

  async createWorkflow(data: {
    name: string;
    description?: string;
    definition: WorkflowDefinition;
    tenantId: string;
    userId: string;
  }) {
    // Validate definition
    const validationResult = this.validator.validate(data.definition);
    if (!validationResult.valid) {
      throw new Error(
        `Workflow validation failed: ${validationResult.errors.map((e) => e.message).join(', ')}`
      );
    }

    return this.prisma.workflow.create({
      data: {
        name: data.name,
        description: data.description,
        definition: data.definition as any,
        status: 'DRAFT',
        tenantId: data.tenantId,
        createdBy: data.userId,
      },
    });
  }

  async updateWorkflow(data: {
    id: string;
    name?: string;
    description?: string;
    definition?: WorkflowDefinition;
    tenantId: string;
  }) {
    // Verify ownership
    const workflow = await this.prisma.workflow.findFirst({
      where: { id: data.id, tenantId: data.tenantId },
    });

    if (!workflow) {
      throw new Error('Workflow not found');
    }

    // Validate definition if provided
    if (data.definition) {
      const validationResult = this.validator.validate(data.definition);
      if (!validationResult.valid) {
        throw new Error(
          `Workflow validation failed: ${validationResult.errors.map((e) => e.message).join(', ')}`
        );
      }
    }

    return this.prisma.workflow.update({
      where: { id: data.id },
      data: {
        name: data.name,
        description: data.description,
        definition: data.definition as any,
      },
    });
  }

  async cloneWorkflow(data: {
    id: string;
    name: string;
    tenantId: string;
    userId: string;
  }) {
    const original = await this.prisma.workflow.findFirst({
      where: { id: data.id, tenantId: data.tenantId },
    });

    if (!original) {
      throw new Error('Workflow not found');
    }

    return this.prisma.workflow.create({
      data: {
        name: data.name,
        description: original.description,
        definition: original.definition as any,
        status: 'DRAFT',
        tenantId: data.tenantId,
        createdBy: data.userId,
        clonedFrom: original.id,
      },
    });
  }

  async listWorkflows(data: {
    tenantId: string;
    status?: string;
    page?: number;
    limit?: number;
  }) {
    const page = data.page || 1;
    const limit = data.limit || 20;
    const skip = (page - 1) * limit;

    const where: any = { tenantId: data.tenantId };
    if (data.status) {
      where.status = data.status;
    }

    const [workflows, total] = await Promise.all([
      this.prisma.workflow.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          creator: {
            select: { id: true, name: true, email: true },
          },
          _count: {
            select: { executions: true },
          },
        },
      }),
      this.prisma.workflow.count({ where }),
    ]);

    return {
      workflows,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  async getWorkflow(data: { id: string; tenantId: string }) {
    const workflow = await this.prisma.workflow.findFirst({
      where: { id: data.id, tenantId: data.tenantId },
      include: {
        creator: {
          select: { id: true, name: true, email: true },
        },
        executions: {
          take: 10,
          orderBy: { createdAt: 'desc' },
        },
      },
    });

    if (!workflow) {
      throw new Error('Workflow not found');
    }

    return workflow;
  }

  async deleteWorkflow(data: { id: string; tenantId: string }) {
    const workflow = await this.prisma.workflow.findFirst({
      where: { id: data.id, tenantId: data.tenantId },
    });

    if (!workflow) {
      throw new Error('Workflow not found');
    }

    return this.prisma.workflow.delete({
      where: { id: data.id },
    });
  }

  async activateWorkflow(data: { id: string; tenantId: string }) {
    const workflow = await this.prisma.workflow.findFirst({
      where: { id: data.id, tenantId: data.tenantId },
    });

    if (!workflow) {
      throw new Error('Workflow not found');
    }

    // Normalizar tipos camelCase para UPPERCASE antes de validar
    const normalizedDefinition = normalizeDefinitionForBackend(workflow.definition);
    const validationResult = this.validator.validate(normalizedDefinition);
    if (!validationResult.valid) {
      throw new Error(
        `Cannot activate workflow: ${validationResult.errors.map((e) => e.message).join(', ')}`
      );
    }

    return this.prisma.workflow.update({
      where: { id: data.id },
      data: { status: 'ACTIVE' },
    });
  }

  async deactivateWorkflow(data: { id: string; tenantId: string }) {
    const workflow = await this.prisma.workflow.findFirst({
      where: { id: data.id, tenantId: data.tenantId },
    });

    if (!workflow) {
      throw new Error('Workflow not found');
    }

    return this.prisma.workflow.update({
      where: { id: data.id },
      data: { status: 'INACTIVE' },
    });
  }

  // Execution Operations

  async executeWorkflow(input: WorkflowExecutionInput) {
    if (process.env.USE_TEMPORAL === 'true') {
      const workflow = await this.prisma.workflow.findFirst({
        where: { id: input.workflowId, tenantId: input.context.tenantId },
      });
      if (!workflow) throw new Error(`Workflow not found: ${input.workflowId}`);
      const definition = normalizeDefinitionForBackend(workflow.definition) as WorkflowDefinition;
      const queued = await this.prisma.$transaction(async (transaction) => {
        const execution = await transaction.workflowExecution.create({
          data: { workflowId: workflow.id, status: 'QUEUED', input: input.input || {} },
        });
        const temporalWorkflowId = `dsl-${workflow.id}-${execution.id}`;
        await this.temporalOutbox.enqueueStartInTransaction(transaction, {
          tenantId: input.context.tenantId,
          workflowId: temporalWorkflowId,
          workflowType: 'dynamicDslWorkflow',
          taskQueue: process.env.TEMPORAL_TASK_QUEUE || 'flowforge-workflows',
          args: [{
            executionId: execution.id,
            workflowId: workflow.id,
            tenantId: input.context.tenantId,
            definition,
            input: input.input,
          }],
          idempotencyKey: `${input.context.tenantId}:${execution.id}:START`,
        });
        return { executionId: execution.id, temporalWorkflowId };
      });
      void this.temporalOutbox.dispatchPending();
      return { ...queued, status: 'QUEUED' as const };
    }

    return this.executor.execute(input);
  }

  async getExecutionHistory(data: {
    workflowId?: string;
    tenantId: string;
    page?: number;
    limit?: number;
    status?: string;
    startDate?: Date;
    endDate?: Date;
  }) {
    // If workflowId is provided, verify workflow ownership
    if (data.workflowId) {
      const workflow = await this.prisma.workflow.findFirst({
        where: { id: data.workflowId, tenantId: data.tenantId },
      });

      if (!workflow) {
        throw new Error('Workflow not found');
      }
    }

    const page = data.page || 1;
    const limit = data.limit || 20;
    const skip = (page - 1) * limit;

    // Build where clause with filters
    const where: any = {};

    if (data.workflowId) {
      where.workflowId = data.workflowId;
    } else {
      // For global view, filter by tenant's workflows
      where.workflow = {
        tenantId: data.tenantId,
      };
    }

    if (data.status) {
      where.status = data.status;
    }

    if (data.startDate || data.endDate) {
      where.createdAt = {};
      if (data.startDate) {
        where.createdAt.gte = data.startDate;
      }
      if (data.endDate) {
        where.createdAt.lte = data.endDate;
      }
    }

    const [executions, total] = await Promise.all([
      this.prisma.workflowExecution.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          workflow: {
            select: {
              id: true,
              name: true,
            },
          },
        },
      }),
      this.prisma.workflowExecution.count({
        where,
      }),
    ]);

    return {
      executions,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  async getExecutionDetails(data: {
    executionId: string;
    workflowId: string;
    tenantId: string;
  }) {
    // Verify workflow ownership
    const workflow = await this.prisma.workflow.findFirst({
      where: { id: data.workflowId, tenantId: data.tenantId },
    });

    if (!workflow) {
      throw new Error('Workflow not found');
    }

    const execution = await this.prisma.workflowExecution.findFirst({
      where: {
        id: data.executionId,
        workflowId: data.workflowId,
      },
      include: {
        logs: {
          orderBy: { timestamp: 'asc' },
        },
      },
    });

    if (!execution) {
      throw new Error('Execution not found');
    }

    return execution;
  }

  async retryExecution(data: {
    executionId: string;
    workflowId: string;
    tenantId: string;
    userId?: string;
  }): Promise<{ newExecutionId: string }> {
    const workflow = await this.prisma.workflow.findFirst({
      where: { id: data.workflowId, tenantId: data.tenantId },
    });

    if (!workflow) {
      throw new Error('Workflow not found');
    }

    const originalExecution = await this.prisma.workflowExecution.findFirst({
      where: {
        id: data.executionId,
        workflowId: data.workflowId,
      },
    });

    if (!originalExecution) {
      throw new Error('Execution not found');
    }

    if (originalExecution.status === 'RUNNING') {
      throw new Error('Cannot retry a running execution');
    }

    const newExecution = await this.prisma.workflowExecution.create({
      data: {
        workflowId: data.workflowId,
        status: 'PENDING',
        input: originalExecution.input || {},
        startedAt: new Date(),
      },
    });

    await this.prisma.workflowExecutionLog.create({
      data: {
        executionId: newExecution.id,
        nodeId: 'system',
        nodeName: 'System',
        nodeType: 'ACTION',
        status: 'completed',
        output: { message: `Retried from execution ${data.executionId}` },
        timestamp: new Date(),
      },
    });

    try {
      const definition = workflow.definition as WorkflowDefinition;
      const validationResult = await this.validator.validate(definition);

      if (!validationResult.valid) {
        throw new Error(`Workflow validation failed: ${validationResult.errors.map(e => e.message).join(', ')}`);
      }

      await this.prisma.workflowExecution.update({
        where: { id: newExecution.id },
        data: { status: 'RUNNING' },
      });

      const result = await this.executor.execute({
        workflowId: data.workflowId,
        input: (originalExecution.input as any) || {},
        context: {
          tenantId: data.tenantId,
          userId: data.userId,
        },
      });

      await this.prisma.workflowExecution.update({
        where: { id: newExecution.id },
        data: {
          status: 'COMPLETED',
          output: result,
          completedAt: new Date(),
        },
      });
    } catch (error) {
      await this.prisma.workflowExecution.update({
        where: { id: newExecution.id },
        data: {
          status: 'FAILED',
          error: error instanceof Error ? error.message : 'Unknown error',
          completedAt: new Date(),
        },
      });

      throw error;
    }

    return { newExecutionId: newExecution.id };
  }

  async cancelExecution(data: {
    executionId: string;
    workflowId: string;
    tenantId: string;
    userId?: string;
  }): Promise<{ success: boolean }> {
    const workflow = await this.prisma.workflow.findFirst({
      where: { id: data.workflowId, tenantId: data.tenantId },
    });

    if (!workflow) {
      throw new Error('Workflow not found');
    }

    const execution = await this.prisma.workflowExecution.findFirst({
      where: {
        id: data.executionId,
        workflowId: data.workflowId,
      },
    });

    if (!execution) {
      throw new Error('Execution not found');
    }

    if (execution.status !== 'RUNNING' && execution.status !== 'PENDING' && execution.status !== 'QUEUED') {
      throw new Error('Can only cancel running or pending executions');
    }

    const temporalWorkflowId = `dsl-${data.workflowId}-${data.executionId}`;
    await this.prisma.$transaction(async (transaction) => {
      await transaction.workflowExecution.update({
        where: { id: data.executionId },
        data: { status: 'CANCELLED', completedAt: new Date(), error: 'Execution cancelled by user' },
      });
      await transaction.workflowExecutionLog.create({
        data: {
          executionId: data.executionId,
          nodeId: 'system',
          nodeName: 'System',
          nodeType: 'ACTION',
          status: 'failed',
          error: `Execution cancelled by user ${data.userId || 'unknown'}`,
          timestamp: new Date(),
        },
      });
      if (process.env.USE_TEMPORAL === 'true') {
        await this.temporalOutbox.enqueueCancelInTransaction(transaction, {
          tenantId: data.tenantId,
          workflowId: temporalWorkflowId,
          idempotencyKey: `${data.tenantId}:${data.executionId}:CANCEL`,
        });
      }
    });
    if (process.env.USE_TEMPORAL === 'true') void this.temporalOutbox.dispatchPending();

    return { success: true };
  }

  async installTemplate(data: {
    templateId: string;
    name: string;
    code: string;
    tenantId: string;
    userId: string;
  }): Promise<{ workflowId: string; workflow: any }> {
    // Parse o código do template para extrair a definição
    const definition = this.parseTemplateCode(data.code, data.templateId);

    // Cria o workflow a partir do template
    const workflow = await this.prisma.workflow.create({
      data: {
        name: data.name,
        description: `Installed from marketplace template: ${data.templateId}`,
        definition: definition as any,
        status: 'DRAFT',
        tenantId: data.tenantId,
        createdBy: data.userId,
      },
    });

    return {
      workflowId: workflow.id,
      workflow,
    };
  }

  listTemplates() {
    return workflowTemplatesCatalog;
  }

  private parseTemplateCode(code: string, templateId: string): any {
    // Definições usam tipos camelCase do frontend para compatibilidade com a paleta do editor visual
    const definitions: Record<string, any> = {
      'ai-scheduling-agent': {
        nodes: [
          { type: 'trigger', id: 'trigger-1', name: 'Appointment Requested', position: { x: 400, y: 0 }, config: { event: 'appointment.requested' }, data: { icon: '🚀' } },
          { type: 'knowledgeBase', id: 'kb-services', name: 'Service Catalog', position: { x: 400, y: 120 }, config: { name: 'Services', category: 'service', content: 'Enter your service descriptions here...' }, description: 'Knowledge base with available services and pricing', data: { icon: '📚' } },
          { type: 'aiDecision', id: 'action-ai-match', name: 'AI Match Service', position: { x: 400, y: 240 }, config: { criteria: 'Match customer request to available services from knowledge base', options: 'book, cancel, reschedule, check_availability' }, description: 'AI identifies the requested service and action', data: { icon: '🎯' } },
          { type: 'switch', id: 'condition-action-type', name: 'Check Action Type', position: { x: 400, y: 360 }, config: { expression: 'request.action', cases: '{"cancel": "path1", "reschedule": "path2", "book": "path3"}' }, description: 'Route by action: book, reschedule, or cancel', data: { icon: '🔀' } },
          { type: 'googleCalendar', id: 'cal-cancel', name: 'Cancel Appointment', position: { x: 100, y: 480 }, config: { action: 'cancelBooking' }, description: 'Cancels the existing appointment', data: { icon: '📅' } },
          { type: 'googleCalendar', id: 'cal-reschedule', name: 'Reschedule Appointment', position: { x: 400, y: 480 }, config: { action: 'cancelBooking' }, description: 'Cancels old booking before rebooking', data: { icon: '📅' } },
          { type: 'googleCalendar', id: 'cal-check', name: 'Check Availability', position: { x: 700, y: 480 }, config: { action: 'checkAvailability' }, description: 'Checks calendar for available time slots', data: { icon: '📅' } },
          { type: 'whatsappMessage', id: 'wa-offer-slots', name: 'Offer Time Slots', position: { x: 700, y: 600 }, config: { action: 'sendMessage', to: '', message: 'Available slots: {{cal-check.slots}}' }, description: 'Sends available slots to customer via WhatsApp', data: { icon: '💬' } },
          { type: 'waitForEvent', id: 'wait-selection', name: 'Wait for Selection', position: { x: 700, y: 720 }, config: { event: 'slot.selected', timeout: '24 hours' }, description: 'Waits for customer to pick a time slot', data: { icon: '⏳' } },
          { type: 'googleCalendar', id: 'cal-book', name: 'Create Booking', position: { x: 700, y: 840 }, config: { action: 'createBooking' }, description: 'Books the appointment on the calendar', data: { icon: '📅' } },
          { type: 'sendNotification', id: 'notification-confirm', name: 'Send Confirmations', position: { x: 700, y: 960 }, config: { message: 'Booking confirmed', channel: 'scheduling' }, description: 'Confirms booking to customer and provider', data: { icon: '🔔' } },
          { type: 'delay', id: 'delay-reminder', name: 'Wait Until 24h Before', position: { x: 700, y: 1080 }, config: { duration: '24 hours' }, description: 'Waits until 24 hours before appointment', data: { icon: '⏰' } },
          { type: 'platformEmail', id: 'email-reminder', name: 'Send Reminder', position: { x: 700, y: 1200 }, config: { to: '', subject: 'Appointment Reminder', body: '' }, description: 'Sends reminder email to customer', data: { icon: '📨' } },
          { type: 'end', id: 'end-1', name: 'Done', position: { x: 400, y: 1350 }, config: {}, data: { icon: '🏁' } },
        ],
        edges: [
          { id: 'e-trigger-kb', source: 'trigger-1', target: 'kb-services' },
          { id: 'e-kb-ai', source: 'kb-services', target: 'action-ai-match' },
          { id: 'e-ai-condition', source: 'action-ai-match', target: 'condition-action-type' },
          { id: 'e-condition-cancel', source: 'condition-action-type', target: 'cal-cancel', label: 'cancel' },
          { id: 'e-condition-reschedule', source: 'condition-action-type', target: 'cal-reschedule', label: 'reschedule' },
          { id: 'e-condition-book', source: 'condition-action-type', target: 'cal-check', label: 'book' },
          { id: 'e-cancel-end', source: 'cal-cancel', target: 'end-1' },
          { id: 'e-reschedule-check', source: 'cal-reschedule', target: 'cal-check' },
          { id: 'e-check-offer', source: 'cal-check', target: 'wa-offer-slots' },
          { id: 'e-offer-wait', source: 'wa-offer-slots', target: 'wait-selection' },
          { id: 'e-wait-book', source: 'wait-selection', target: 'cal-book' },
          { id: 'e-book-confirm', source: 'cal-book', target: 'notification-confirm' },
          { id: 'e-confirm-delay', source: 'notification-confirm', target: 'delay-reminder' },
          { id: 'e-delay-reminder', source: 'delay-reminder', target: 'email-reminder' },
          { id: 'e-reminder-end', source: 'email-reminder', target: 'end-1' },
        ],
      },
      'lead-to-customer': {
        nodes: [
          { type: 'trigger', id: 'trigger-1', name: 'Lead Created', position: { x: 250, y: 0 }, config: { event: 'lead.created' }, data: { icon: '🚀' } },
          { type: 'sendEmail', id: 'email-welcome', name: 'Send Welcome Email', position: { x: 250, y: 120 }, config: { to: '', subject: 'Welcome', body: '' }, description: 'Sends welcome email to the new lead', data: { icon: '📧' } },
          { type: 'delay', id: 'delay-1', name: 'Wait 2 Days', position: { x: 250, y: 240 }, config: { duration: '2 days' }, data: { icon: '⏰' } },
          { type: 'aiDecision', id: 'action-score', name: 'Calculate Lead Score', position: { x: 250, y: 360 }, config: { criteria: 'Score lead based on engagement', options: 'hot, warm, cold' }, description: 'Scores the lead based on engagement', data: { icon: '🎯' } },
          { type: 'ifElse', id: 'condition-hot', name: 'Is Hot Lead?', position: { x: 250, y: 480 }, config: { condition: 'score > 70' }, data: { icon: '❓' } },
          { type: 'sendNotification', id: 'notify-hot', name: 'Notify Sales Team', position: { x: 50, y: 600 }, config: { message: 'Hot lead detected', channel: 'sales' }, data: { icon: '🔔' } },
          { type: 'delay', id: 'delay-2', name: 'Wait 5 Days', position: { x: 250, y: 600 }, config: { duration: '5 days' }, data: { icon: '⏰' } },
          { type: 'sendEmail', id: 'email-followup', name: 'Send Follow-up', position: { x: 250, y: 720 }, config: { to: '', subject: 'Ready for a demo?', body: '' }, description: 'Follow-up email to schedule a demo', data: { icon: '📧' } },
          { type: 'end', id: 'end-1', name: 'Done', position: { x: 250, y: 840 }, config: {}, data: { icon: '🏁' } },
        ],
        edges: [
          { id: 'e1', source: 'trigger-1', target: 'email-welcome' },
          { id: 'e2', source: 'email-welcome', target: 'delay-1' },
          { id: 'e3', source: 'delay-1', target: 'action-score' },
          { id: 'e4', source: 'action-score', target: 'condition-hot' },
          { id: 'e5', source: 'condition-hot', target: 'notify-hot', label: 'yes' },
          { id: 'e6', source: 'condition-hot', target: 'delay-2', label: 'no' },
          { id: 'e7', source: 'notify-hot', target: 'delay-2' },
          { id: 'e8', source: 'delay-2', target: 'email-followup' },
          { id: 'e9', source: 'email-followup', target: 'end-1' },
        ],
      },
    };

    if (definitions[templateId]) {
      return definitions[templateId];
    }

    // Fallback genérico para templates sem definição customizada
    return {
      nodes: [
        { type: 'trigger', id: 'trigger-1', name: 'Manual Trigger', position: { x: 250, y: 50 }, config: {}, data: { icon: '🚀' } },
        { type: 'webhook', id: 'action-1', name: 'Template Code', position: { x: 250, y: 200 }, config: { url: '', method: 'POST' }, description: `Installed from template: ${templateId}`, data: { icon: '🌐' } },
        { type: 'end', id: 'end-1', name: 'End', position: { x: 250, y: 350 }, config: {}, data: { icon: '🏁' } },
      ],
      edges: [
        { id: 'edge-1', source: 'trigger-1', target: 'action-1' },
        { id: 'edge-2', source: 'action-1', target: 'end-1' },
      ],
    };
  }

  // Epic 6: Observability - Timeline Endpoint
  async getExecutionTimeline(data: {
    executionId: string;
    workflowId: string;
    tenantId: string;
  }) {
    // Verificar ownership do workflow
    const workflow = await this.prisma.workflow.findFirst({
      where: { id: data.workflowId, tenantId: data.tenantId },
    });

    if (!workflow) {
      throw new Error('Workflow not found');
    }

    // Buscar execution com logs
    const execution = await this.prisma.workflowExecution.findFirst({
      where: {
        id: data.executionId,
        workflowId: data.workflowId,
      },
      include: {
        logs: {
          orderBy: { timestamp: 'asc' },
        },
      },
    });

    if (!execution) {
      throw new Error('Execution not found');
    }

    // Processar logs em timeline
    const nodes = execution.logs.map((log) => ({
      nodeId: log.nodeId,
      nodeName: log.nodeName,
      nodeType: log.nodeType,
      status: log.status,
      startedAt: log.timestamp,
      completedAt: log.duration
        ? new Date(log.timestamp.getTime() + log.duration)
        : log.timestamp,
      duration: log.duration || 0,
      input: log.input,
      output: log.output,
      error: log.error,
    }));

    const totalDuration =
      execution.completedAt && execution.startedAt
        ? execution.completedAt.getTime() - execution.startedAt.getTime()
        : 0;

    return {
      executionId: execution.id,
      startedAt: execution.startedAt,
      completedAt: execution.completedAt,
      totalDuration,
      nodes,
      summary: {
        totalNodes: nodes.length,
        completedNodes: nodes.filter((n) => n.status === 'completed').length,
        failedNodes: nodes.filter((n) => n.status === 'failed').length,
        successRate:
          nodes.length > 0
            ? (nodes.filter((n) => n.status === 'completed').length / nodes.length) * 100
            : 0,
      },
    };
  }

  // Epic 6: Observability - Metrics Endpoint
  async getWorkflowMetrics(data: {
    workflowId: string;
    from: Date;
    to: Date;
    tenantId: string;
  }) {
    // Verificar ownership
    const workflow = await this.prisma.workflow.findFirst({
      where: { id: data.workflowId, tenantId: data.tenantId },
    });

    if (!workflow) {
      throw new Error('Workflow not found');
    }

    // Buscar executions no período
    const executions = await this.prisma.workflowExecution.findMany({
      where: {
        workflowId: data.workflowId,
        startedAt: {
          gte: data.from,
          lte: data.to,
        },
      },
      include: {
        logs: true,
      },
    });

    // Cálculos agregados
    const total = executions.length;
    const completed = executions.filter((e) => e.status === 'COMPLETED').length;
    const failed = executions.filter((e) => e.status === 'FAILED').length;
    const cancelled = executions.filter((e) => e.status === 'CANCELLED').length;

    // Durations (apenas executions completadas)
    const durations = executions
      .filter((e) => e.completedAt && e.startedAt)
      .map((e) => e.completedAt!.getTime() - e.startedAt!.getTime());

    const sortedDurations = [...durations].sort((a, b) => a - b);

    // Erros por node
    const errorsByNode: Record<string, number> = {};
    const failedExecutions = executions.filter((e) => e.status === 'FAILED');
    executions.forEach((exec) => {
      exec.logs
        .filter((log) => log.status === 'failed')
        .forEach((log) => {
          errorsByNode[log.nodeId] = (errorsByNode[log.nodeId] || 0) + 1;
        });
    });

    // Top slow nodes
    const nodeDurations: Record<
      string,
      { total: number; count: number; name: string }
    > = {};
    executions.forEach((exec) => {
      exec.logs.forEach((log) => {
        if (log.duration) {
          if (!nodeDurations[log.nodeId]) {
            nodeDurations[log.nodeId] = { total: 0, count: 0, name: log.nodeName };
          }
          nodeDurations[log.nodeId].total += log.duration;
          nodeDurations[log.nodeId].count += 1;
        }
      });
    });

    const topSlowNodes = Object.entries(nodeDurations)
      .map(([nodeId, data]) => ({
        nodeId,
        nodeName: data.name,
        avgDuration: data.total / data.count,
      }))
      .sort((a, b) => b.avgDuration - a.avgDuration)
      .slice(0, 10);

    return {
      workflowId: data.workflowId,
      period: {
        from: data.from,
        to: data.to,
      },
      executions: {
        total,
        completed,
        failed,
        cancelled,
        successRate: total > 0 ? (completed / total) * 100 : 0,
      },
      performance: {
        avgDuration:
          durations.length > 0 ? durations.reduce((a, b) => a + b, 0) / durations.length : 0,
        minDuration: durations.length > 0 ? Math.min(...durations) : 0,
        maxDuration: durations.length > 0 ? Math.max(...durations) : 0,
        p50Duration:
          sortedDurations.length > 0
            ? sortedDurations[Math.floor(sortedDurations.length * 0.5)]
            : 0,
        p95Duration:
          sortedDurations.length > 0
            ? sortedDurations[Math.floor(sortedDurations.length * 0.95)]
            : 0,
      },
      errors: {
        totalErrors: failed,
        errorsByNode,
        errorsByType: this.categorizeErrors(failedExecutions),
      },
      topSlowNodes,
    };
  }

  // Epic 5: Human-in-the-Loop - User Tasks Management
  async listUserTasks(data: {
    tenantId: string;
    status?: string;
    assignedTo?: string;
    page?: number;
    limit?: number;
  }) {
    const page = data.page || 1;
    const limit = data.limit || 20;
    const skip = (page - 1) * limit;

    const where: any = {
      execution: {
        workflow: {
          tenantId: data.tenantId,
        },
      },
    };

    if (data.status) {
      where.status = data.status;
    }

    if (data.assignedTo) {
      where.assignedTo = data.assignedTo;
    }

    const [tasks, total] = await Promise.all([
      this.prisma.workflowUserTask.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          execution: {
            include: {
              workflow: {
                select: {
                  id: true,
                  name: true,
                },
              },
            },
          },
          assignee: {
            select: {
              id: true,
              name: true,
              email: true,
            },
          },
        },
      }),
      this.prisma.workflowUserTask.count({ where }),
    ]);

    return {
      tasks,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  async getUserTask(data: {
    taskId: string;
    tenantId: string;
  }) {
    const task = await this.prisma.workflowUserTask.findFirst({
      where: {
        id: data.taskId,
        execution: {
          workflow: {
            tenantId: data.tenantId,
          },
        },
      },
      include: {
        execution: {
          include: {
            workflow: {
              select: {
                id: true,
                name: true,
                definition: true,
              },
            },
          },
        },
        assignee: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
      },
    });

    if (!task) {
      throw new Error('User task not found');
    }

    return task;
  }

  async completeUserTask(data: {
    taskId: string;
    result: Record<string, any>;
    tenantId: string;
    userId: string;
  }) {
    // Verify task ownership
    const task = await this.prisma.workflowUserTask.findFirst({
      where: {
        id: data.taskId,
        execution: {
          workflow: {
            tenantId: data.tenantId,
          },
        },
      },
      include: {
        execution: true,
      },
    });

    if (!task) {
      throw new Error('User task not found');
    }

    if (task.status === 'COMPLETED') {
      throw new Error('Task already completed');
    }

    if (task.status === 'CANCELLED') {
      throw new Error('Task is cancelled');
    }

    // Update task
    await this.prisma.workflowUserTask.update({
      where: { id: data.taskId },
      data: {
        status: 'COMPLETED',
        result: data.result,
        completedAt: new Date(),
      },
    });

    // Resume workflow execution
    await this.resumeWorkflow({
      executionId: task.executionId,
      tenantId: data.tenantId,
      userId: data.userId,
      taskResult: data.result,
    });

    return { success: true };
  }

  async resumeWorkflow(data: {
    executionId: string;
    tenantId: string;
    userId: string;
    taskResult: Record<string, any>;
  }) {
    // Verify execution ownership
    const execution = await this.prisma.workflowExecution.findFirst({
      where: {
        id: data.executionId,
        workflow: {
          tenantId: data.tenantId,
        },
      },
      include: {
        workflow: true,
      },
    });

    if (!execution) {
      throw new Error('Execution not found');
    }

    if (execution.status !== 'PAUSED') {
      throw new Error('Execution is not paused');
    }

    // Update execution status to RUNNING
    await this.prisma.workflowExecution.update({
      where: { id: data.executionId },
      data: { status: 'RUNNING' },
    });

    // Continue execution from where it was paused
    // Note: This is a simplified version. In production, you'd need to:
    // 1. Store the current node ID when pausing
    // 2. Resume from that node with the task result
    // 3. Handle the execution graph properly

    const definition = execution.workflow.definition as WorkflowDefinition;
    const result = await this.executor.execute({
      workflowId: execution.workflowId,
      input: {
        ...(execution.input as any),
        userTaskResult: data.taskResult,
      },
      context: {
        tenantId: data.tenantId,
        userId: data.userId,
      },
    });

    // Update execution with final result
    await this.prisma.workflowExecution.update({
      where: { id: data.executionId },
      data: {
        status: result.success ? 'COMPLETED' : 'FAILED',
        output: result.output,
        error: result.error,
        completedAt: new Date(),
      },
    });

    return { success: true };
  }

  // Epic 6.3: Alerting System
  async createAlert(data: {
    workflowId: string;
    name: string;
    description?: string;
    type: string;
    severity: string;
    threshold: number;
    timeWindow: number;
    channels: string[];
    emailTo?: string[];
    slackWebhook?: string;
    webhookUrl?: string;
    tenantId: string;
  }) {
    // Verify workflow ownership
    const workflow = await this.prisma.workflow.findFirst({
      where: { id: data.workflowId, tenantId: data.tenantId },
    });

    if (!workflow) {
      throw new Error('Workflow not found');
    }

    const alert = await this.prisma.workflowAlert.create({
      data: {
        workflowId: data.workflowId,
        name: data.name,
        description: data.description,
        type: data.type as any,
        severity: data.severity as any,
        threshold: data.threshold,
        timeWindow: data.timeWindow,
        channels: data.channels as any,
        emailTo: data.emailTo || [],
        slackWebhook: data.slackWebhook,
        webhookUrl: data.webhookUrl,
      },
    });

    return alert;
  }

  async listAlerts(data: {
    workflowId?: string;
    tenantId: string;
    enabled?: boolean;
  }) {
    const where: any = {
      workflow: {
        tenantId: data.tenantId,
      },
    };

    if (data.workflowId) {
      where.workflowId = data.workflowId;
    }

    if (data.enabled !== undefined) {
      where.enabled = data.enabled;
    }

    const alerts = await this.prisma.workflowAlert.findMany({
      where,
      include: {
        workflow: {
          select: {
            id: true,
            name: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    return alerts;
  }

  async getAlert(data: {
    alertId: string;
    tenantId: string;
  }) {
    const alert = await this.prisma.workflowAlert.findFirst({
      where: {
        id: data.alertId,
        workflow: {
          tenantId: data.tenantId,
        },
      },
      include: {
        workflow: {
          select: {
            id: true,
            name: true,
          },
        },
      },
    });

    if (!alert) {
      throw new Error('Alert not found');
    }

    return alert;
  }

  async updateAlert(data: {
    alertId: string;
    name?: string;
    description?: string;
    threshold?: number;
    timeWindow?: number;
    enabled?: boolean;
    channels?: string[];
    emailTo?: string[];
    slackWebhook?: string;
    webhookUrl?: string;
    tenantId: string;
  }) {
    // Verify alert ownership
    const alert = await this.prisma.workflowAlert.findFirst({
      where: {
        id: data.alertId,
        workflow: {
          tenantId: data.tenantId,
        },
      },
    });

    if (!alert) {
      throw new Error('Alert not found');
    }

    const updated = await this.prisma.workflowAlert.update({
      where: { id: data.alertId },
      data: {
        name: data.name,
        description: data.description,
        threshold: data.threshold,
        timeWindow: data.timeWindow,
        enabled: data.enabled,
        channels: data.channels as any,
        emailTo: data.emailTo,
        slackWebhook: data.slackWebhook,
        webhookUrl: data.webhookUrl,
      },
    });

    return updated;
  }

  async deleteAlert(data: {
    alertId: string;
    tenantId: string;
  }) {
    // Verify alert ownership
    const alert = await this.prisma.workflowAlert.findFirst({
      where: {
        id: data.alertId,
        workflow: {
          tenantId: data.tenantId,
        },
      },
    });

    if (!alert) {
      throw new Error('Alert not found');
    }

    await this.prisma.workflowAlert.delete({
      where: { id: data.alertId },
    });

    return { success: true };
  }

  async checkAlerts(data: {
    workflowId: string;
    tenantId: string;
  }) {
    const COOLDOWN_MINUTES = 15;

    // Get enabled alerts that haven't been triggered recently (rate limiting)
    const alerts = await this.prisma.workflowAlert.findMany({
      where: {
        workflowId: data.workflowId,
        enabled: true,
        workflow: {
          tenantId: data.tenantId,
        },
        OR: [
          { lastTriggered: null },
          {
            lastTriggered: {
              lt: new Date(Date.now() - COOLDOWN_MINUTES * 60 * 1000),
            },
          },
        ],
      },
    });

    const triggeredAlerts: typeof alerts = [];

    for (const alert of alerts) {
      const shouldTrigger = await this.evaluateAlert(alert, data.tenantId);

      if (shouldTrigger) {
        // Update alert metadata
        await this.prisma.workflowAlert.update({
          where: { id: alert.id },
          data: {
            lastTriggered: new Date(),
            triggerCount: { increment: 1 },
          },
        });

        // Send notifications
        await this.sendAlertNotifications(alert);

        triggeredAlerts.push(alert);
      }
    }

    return { triggeredAlerts };
  }

  private async evaluateAlert(alert: any, tenantId: string): Promise<boolean> {
    const timeWindowStart = new Date(Date.now() - alert.timeWindow * 60 * 1000);

    // Get executions in time window
    const executions = await this.prisma.workflowExecution.findMany({
      where: {
        workflowId: alert.workflowId,
        createdAt: { gte: timeWindowStart },
      },
    });

    if (executions.length === 0) return false;

    switch (alert.type) {
      case 'ERROR_RATE': {
        const failed = executions.filter(e => e.status === 'FAILED').length;
        const errorRate = (failed / executions.length) * 100;
        return errorRate >= alert.threshold;
      }

      case 'SUCCESS_RATE': {
        const completed = executions.filter(e => e.status === 'COMPLETED').length;
        const successRate = (completed / executions.length) * 100;
        return successRate <= alert.threshold; // Alert if below threshold
      }

      case 'EXECUTION_DURATION': {
        const durations = executions
          .filter(e => e.startedAt && e.completedAt)
          .map(e => {
            const start = new Date(e.startedAt!).getTime();
            const end = new Date(e.completedAt!).getTime();
            return end - start;
          });

        if (durations.length === 0) return false;

        const avgDuration = durations.reduce((a, b) => a + b, 0) / durations.length;
        return avgDuration >= alert.threshold;
      }

      case 'EXECUTION_FAILED': {
        // Alert on any failed execution
        const recentFailed = executions.filter(e => e.status === 'FAILED');
        return recentFailed.length > 0;
      }

      case 'EXECUTION_COUNT': {
        return executions.length >= alert.threshold;
      }

      default:
        return false;
    }
  }

  private async sendAlertNotifications(alert: any): Promise<void> {
    const promises: Promise<void>[] = [];

    // Send email notifications
    if (alert.channels.includes('EMAIL') && alert.emailTo?.length > 0) {
      promises.push(this.sendEmailAlert(alert));
    }

    // Send Slack notifications
    if (alert.channels.includes('SLACK') && alert.slackWebhook) {
      promises.push(this.sendSlackAlert(alert));
    }

    // Send webhook notifications
    if (alert.channels.includes('WEBHOOK') && alert.webhookUrl) {
      promises.push(this.sendWebhookAlert(alert));
    }

    await Promise.allSettled(promises);
  }

  private async sendEmailAlert(alert: any): Promise<void> {
    const workflow = await this.prisma.workflow.findUnique({
      where: { id: alert.workflowId },
      select: { name: true },
    });

    await this.emailService.sendAlertEmail(
      {
        name: alert.name,
        severity: alert.severity,
        type: alert.type,
        threshold: alert.threshold,
        timeWindow: alert.timeWindow,
        workflowName: workflow?.name || 'Unknown',
      },
      alert.emailTo,
    );
  }

  private async sendSlackAlert(alert: any): Promise<void> {
    await pRetry(
      async () => {
        const payload = {
          text: `🚨 Workflow Alert: ${alert.name}`,
          blocks: [
            {
              type: 'header',
              text: {
                type: 'plain_text',
                text: `🚨 ${alert.name}`,
              },
            },
            {
              type: 'section',
              fields: [
                {
                  type: 'mrkdwn',
                  text: `*Severity:*\n${alert.severity}`,
                },
                {
                  type: 'mrkdwn',
                  text: `*Type:*\n${alert.type}`,
                },
                {
                  type: 'mrkdwn',
                  text: `*Threshold:*\n${alert.threshold}`,
                },
                {
                  type: 'mrkdwn',
                  text: `*Time Window:*\n${alert.timeWindow} minutes`,
                },
              ],
            },
          ],
        };

        const response = await fetch(alert.slackWebhook, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });

        if (!response.ok) {
          throw new Error(`Slack API error: ${response.status}`);
        }
      },
      {
        retries: 3,
        minTimeout: 1000,
        maxTimeout: 5000,
        onFailedAttempt: (error) => {
          this.logger.log(
            `[ALERT] Slack notification attempt ${error.attemptNumber} failed. ${error.retriesLeft} retries left.`,
          );
        },
      },
    ).catch((error: unknown) => {
      const message = error instanceof Error ? error.message : 'Unknown error';
      this.logger.error('[ALERT] Failed to send Slack notification after retries:', message);
    });
  }

  private async sendWebhookAlert(alert: any): Promise<void> {
    await pRetry(
      async () => {
        const payload = {
          alertId: alert.id,
          alertName: alert.name,
          workflowId: alert.workflowId,
          type: alert.type,
          severity: alert.severity,
          threshold: alert.threshold,
          timeWindow: alert.timeWindow,
          triggeredAt: new Date().toISOString(),
        };

        const response = await fetch(alert.webhookUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });

        if (!response.ok) {
          throw new Error(`Webhook error: ${response.status}`);
        }
      },
      {
        retries: 3,
        minTimeout: 1000,
        maxTimeout: 5000,
      },
    ).catch((error: unknown) => {
      const message = error instanceof Error ? error.message : 'Unknown error';
      this.logger.error('[ALERT] Failed to send webhook notification after retries:', message);
    });
  }

  private categorizeErrors(failedExecutions: any[]): Record<string, number> {
    const errorsByType: Record<string, number> = {};

    failedExecutions.forEach((exec) => {
      if (exec.error) {
        let errorType = 'UNKNOWN';

        const errorLower = exec.error.toLowerCase();
        if (errorLower.includes('network') || errorLower.includes('fetch')) {
          errorType = 'NETWORK';
        } else if (errorLower.includes('timeout')) {
          errorType = 'TIMEOUT';
        } else if (errorLower.includes('validation') || errorLower.includes('invalid')) {
          errorType = 'VALIDATION';
        } else if (errorLower.includes('permission') || errorLower.includes('unauthorized')) {
          errorType = 'PERMISSION';
        } else if (errorLower.includes('not found') || errorLower.includes('404')) {
          errorType = 'NOT_FOUND';
        }

        errorsByType[errorType] = (errorsByType[errorType] || 0) + 1;
      }
    });

    return errorsByType;
  }
}
