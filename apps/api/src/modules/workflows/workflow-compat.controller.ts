import {
  Body,
  Controller,
  HttpException,
  HttpStatus,
  Logger,
  Post,
  Req,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { WorkflowsService } from './workflows.service';
import {
  WorkflowCodeParserService,
  type ExtractedWorkflow,
} from './workflow-code-parser.service';
import { EmailService } from '../email/email.service';
import { NotificationsService } from '../notifications/notifications.service';
import { TasksService } from '../tasks/tasks.service';
import type { WorkflowDefinition } from './workflow-dsl.schema';

interface AuthContext {
  userId: string;
  tenantId: string;
}

/**
 * REST compatibility adapter for the FlowForge SDK and CLI.
 *
 * The SDK (`packages/sdk/src/step-helpers.ts`) and CLI
 * (`packages/cli/src/commands/workflow-deploy.ts` / `workflow-test.ts`) call
 * these REST endpoints. Previously they did not exist and degraded to `[Mock]`
 * or 404. This controller wires them to the real services.
 */
@Controller('api/workflows')
export class WorkflowCompatController {
  private readonly logger = new Logger(WorkflowCompatController.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly workflowsService: WorkflowsService,
    private readonly codeParser: WorkflowCodeParserService,
    private readonly emailService: EmailService,
    private readonly notificationsService: NotificationsService,
    private readonly tasksService: TasksService,
  ) {}

  @Post('deploy')
  async deploy(@Req() req: any, @Body() body: any) {
    const auth = await this.authenticate(req);
    const extracted = this.extractFromCode(body);
    const workflow = await this.workflowsService.createWorkflow({
      name: extracted.name || body?.name || 'workflow',
      description: body?.description,
      definition: this.buildDefinition(extracted),
      tenantId: auth.tenantId,
      userId: auth.userId,
    });
    return { id: workflow.id, name: workflow.name };
  }

  @Post('test')
  async test(@Req() req: any, @Body() body: any) {
    const auth = await this.authenticate(req);
    const extracted = this.extractFromCode(body);
    const input = body?.input || {};

    const workflow = await this.workflowsService.createWorkflow({
      name: extracted.name || body?.name || 'workflow',
      description: body?.description,
      definition: this.buildDefinition(extracted),
      tenantId: auth.tenantId,
      userId: auth.userId,
    });

    // The executor only runs ACTIVE workflows, so activate before executing.
    await this.prisma.workflow.update({
      where: { id: workflow.id },
      data: { status: 'ACTIVE' },
    });

    const startedAt = Date.now();
    const result = await this.workflowsService.executeWorkflow({
      workflowId: workflow.id,
      input,
      context: { tenantId: auth.tenantId, userId: auth.userId },
    });
    const duration = Date.now() - startedAt;

    const isSuccess = 'success' in result ? result.success : true;
    const output = 'output' in result ? result.output : ('executionId' in result ? { executionId: result.executionId } : undefined);

    return {
      status: 'status' in result && result.status === 'QUEUED' ? 'QUEUED' : isSuccess ? 'COMPLETED' : 'FAILED',
      duration,
      output,
    };
  }

  @Post('actions/email')
  async actionEmail(@Req() req: any, @Body() body: any) {
    const auth = await this.authenticate(req);
    this.assertTenant(body, auth);
    const config = body?.config || {};
    const email = await this.emailService.sendEmail(config, auth.tenantId, auth.userId);
    return { success: true, emailId: email.id };
  }

  @Post('actions/notification')
  async actionNotification(@Req() req: any, @Body() body: any) {
    const auth = await this.authenticate(req);
    this.assertTenant(body, auth);
    const config = body?.config || {};
    const notification = await this.notificationsService.createNotification({
      tenantId: auth.tenantId,
      userId: auth.userId,
      type: config.type || 'BOOKING_CREATED',
      title: config.title || 'Workflow Notification',
      message: config.message || '',
      metadata: {
        channel: config.channel,
        priority: config.priority,
        recipients: config.recipients,
        executionId: body?.executionId,
        stepId: body?.stepId,
      },
    });
    return { success: true, notificationId: notification.id };
  }

  @Post('actions/task')
  async actionTask(@Req() req: any, @Body() body: any) {
    const auth = await this.authenticate(req);
    this.assertTenant(body, auth);
    const config = body?.config || {};
    const task = await this.tasksService.create(
      {
        title: config.title,
        description: config.description,
        status: config.status || 'TODO',
        dueDate: config.dueDate,
        assigneeId: config.assignee,
        leadId: config.leadId,
        dealId: config.dealId,
      },
      auth.tenantId,
    );
    return { success: true, taskId: task.id };
  }

  private extractFromCode(body: any): ExtractedWorkflow {
    const code = body?.code;
    if (typeof code !== 'string' || code.trim() === '') {
      throw new HttpException('code is required', HttpStatus.UNPROCESSABLE_ENTITY);
    }
    try {
      return this.codeParser.extractWorkflowDefinition(code);
    } catch (error) {
      const cause = error instanceof Error ? error.message : 'Unknown parse error';
      throw new HttpException(`Invalid workflow code: ${cause}`, HttpStatus.UNPROCESSABLE_ENTITY);
    }
  }

  private buildDefinition(extracted: ExtractedWorkflow): WorkflowDefinition {
    const triggerType = this.mapTriggerType(extracted.trigger);
    return {
      nodes: [
        {
          id: 'trigger-1',
          type: 'TRIGGER',
          name: 'Trigger',
          position: { x: 0, y: 0 },
          config: {
            triggerType,
            eventType: extracted.trigger.event as string | undefined,
            schedule: extracted.trigger.schedule as string | undefined,
          },
        },
      ],
      edges: [],
    };
  }

  private mapTriggerType(trigger: Record<string, unknown>): 'MANUAL' | 'WEBHOOK' | 'SCHEDULE' | 'EVENT' {
    if (typeof trigger.schedule === 'string') {
      return 'SCHEDULE';
    }
    if (typeof trigger.event === 'string') {
      return 'EVENT';
    }
    if (typeof trigger.webhook === 'string' || typeof trigger.webhookPath === 'string') {
      return 'WEBHOOK';
    }
    return 'MANUAL';
  }

  private assertTenant(body: any, auth: AuthContext): void {
    if (body?.tenantId && body.tenantId !== auth.tenantId) {
      throw new HttpException('Tenant mismatch', HttpStatus.FORBIDDEN);
    }
  }

  private async authenticate(req: any): Promise<AuthContext> {
    const authHeader = req?.headers?.authorization || '';
    const token = authHeader.replace('Bearer ', '');

    if (!token) {
      throw new HttpException('Unauthorized', HttpStatus.UNAUTHORIZED);
    }

    let userId: string | undefined;
    try {
      const base64Payload = token.split('.')[1];
      if (base64Payload) {
        const payload = JSON.parse(Buffer.from(base64Payload, 'base64').toString());
        userId = payload.sub;
      }
    } catch (error) {
      this.logger.error('Error decoding token', error);
    }

    if (!userId) {
      throw new HttpException('Unauthorized', HttpStatus.UNAUTHORIZED);
    }

    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: { tenant: true },
    });

    if (!user || !user.tenantId) {
      throw new HttpException('Unauthorized', HttpStatus.UNAUTHORIZED);
    }

    const tenant = await this.prisma.tenant.findUnique({
      where: { id: user.tenantId },
    });

    if (!tenant) {
      throw new HttpException('Unauthorized', HttpStatus.UNAUTHORIZED);
    }

    return { userId: user.id, tenantId: user.tenantId };
  }
}
