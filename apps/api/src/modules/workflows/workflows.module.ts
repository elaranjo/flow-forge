import { Module } from '@nestjs/common';
import { WorkflowsService } from './workflows.service';
import { WorkflowCodeParserService } from './workflow-code-parser.service';
import { WorkflowValidator } from './workflow.validator';
import { WorkflowExecutor } from './workflow.executor';
import { WorkflowTriggerService } from './workflow-trigger.service';
import { AlertSchedulerService } from './alert-scheduler.service';
import { LogRetentionService } from './log-retention.service';
import { WorkflowOwnershipService } from './workflow-ownership.service';
import { NotificationsModule } from '../notifications/notifications.module';
import { PluginsModule } from '../plugins/plugins.module';
import { CalendarModule } from '../calendar/calendar.module';
import { EmailModule } from '../email/email.module';
import { TasksModule } from '../tasks/tasks.module';
import { TelegramConnector } from '../telegram/telegram.connector';
import { WhatsAppConnector } from '../whatsapp/whatsapp.connector';
import { WorkflowCompatController } from './workflow-compat.controller';
import { ScriptSandboxService } from './script-sandbox.service';
import { TemporalOutboxModule } from '../temporal-outbox/temporal-outbox.module';

@Module({
  imports: [NotificationsModule, PluginsModule, CalendarModule, EmailModule, TasksModule, TemporalOutboxModule],
  controllers: [WorkflowCompatController],
  providers: [
    WorkflowsService,
    WorkflowCodeParserService,
    WorkflowValidator,
    WorkflowExecutor,
    WorkflowTriggerService,
    AlertSchedulerService,
    LogRetentionService,
    WorkflowOwnershipService,
    TelegramConnector,
    WhatsAppConnector,
    ScriptSandboxService,
  ],
  exports: [WorkflowsService, WorkflowExecutor, WorkflowOwnershipService, ScriptSandboxService],
})
export class WorkflowsModule {}
