import { Injectable } from '@nestjs/common';
import { CircuitBreakerService } from '../common/circuit-breaker/circuit-breaker.service';
import { CalendarService } from '../modules/calendar';
import { CalendarSyncService } from '../modules/calendar/calendar-sync.service';
import { ActivityService } from '../modules/activity/activity.service';
import { AnalyticsService } from '../modules/analytics/analytics.service';
import { EmailService } from '../modules/email/email.service';
import { EmailTemplateService } from '../modules/email-template/email-template.service';
import { ContactsService } from '../modules/contacts/contacts.service';
import { CustomFieldsService } from '../modules/custom-fields/custom-fields.service';
import { DashboardService } from '../modules/dashboard/dashboard.service';
import { DealsService } from '../modules/deals/deals.service';
import { JobsService } from '../modules/jobs/jobs.service';
import { LeadImportService } from '../modules/leads/leads.import.service';
import { LeadMergesService } from '../modules/leads/lead-merges.service';
import { LeadAssignmentService } from '../modules/leads/lead-assignment.service';
import { LeadsService } from '../modules/leads/leads.service';
import { NotesService } from '../modules/notes/notes.service';
import { NotificationsService } from '../modules/notifications';
import { OAuthConnectionsService } from '../modules/oauth-connections/oauth-connections.service';
import { PipelinesService } from '../modules/pipelines/pipelines.service';
import { PluginRegistryService } from '../modules/plugins/plugin-registry.service';
import { ApiKeyService } from '../modules/rbac/api-key.service';
import { RbacService } from '../modules/rbac/rbac.service';
import { EncryptionKeyService } from '../modules/security/encryption-key.service';
import { EncryptionService } from '../modules/security/encryption.service';
import { ServicesService } from '../modules/services';
import { SmartTriggersService } from '../modules/smart-triggers/smart-triggers.service';
import { SSOService } from '../modules/sso/sso.service';
import { TagsService } from '../modules/tags/tags.service';
import { TasksService } from '../modules/tasks/tasks.service';
import { TelegramService } from '../modules/telegram/telegram.service';
import { TwilioWhatsAppConnector } from '../modules/twilio-whatsapp/twilio-whatsapp.connector';
import { TwilioWhatsAppService } from '../modules/twilio-whatsapp/twilio-whatsapp.service';
import { UserManagementService } from '../modules/user-management/user-management.service';
import { UsersService } from '../modules/users/users.service';
import { WhatsAppConnector } from '../modules/whatsapp/whatsapp.connector';
import { WhatsAppService } from '../modules/whatsapp/whatsapp.service';
import { WhiteLabelService } from '../modules/white-label/white-label.service';
import { WorkflowOwnershipService } from '../modules/workflows/workflow-ownership.service';
import { WorkflowsService } from '../modules/workflows/workflows.service';
import { AutomationsService } from '../modules/automations/automations.service';
import { CompaniesService } from '../modules/companies/companies.service';
import { PlatformAdminService } from '../modules/platform-admin/platform-admin.service';
import { StripeRouter } from '../modules/stripe/stripe.router';
import { AuditLogComplianceService } from '../modules/audit-logs/audit-log-compliance.service';
import { AuditLogRetentionService } from '../modules/audit-logs/audit-log-retention.service';
import { AuditLogsService } from '../modules/audit-logs/audit-logs.service';
import { AuditLogSIEMService } from '../modules/audit-logs/audit-log-siem.service';
import type {
  AppRouterAutomationDeps,
  AppRouterBusinessDeps,
  AppRouterCommunicationDeps,
  AppRouterPlatformDeps,
} from './app-router.registry';

@Injectable()
export class TrpcBusinessDeps {
  constructor(
    private readonly leadsService: LeadsService,
    private readonly leadImportService: LeadImportService,
    private readonly leadMergesService: LeadMergesService,
    private readonly leadAssignmentService: LeadAssignmentService,
    private readonly pipelinesService: PipelinesService,
    private readonly tasksService: TasksService,
    private readonly dealsService: DealsService,
    private readonly companiesService: CompaniesService,
    private readonly contactsService: ContactsService,
    private readonly activityService: ActivityService,
    private readonly dashboardService: DashboardService,
    private readonly tagsService: TagsService,
    private readonly notesService: NotesService,
    private readonly customFieldsService: CustomFieldsService,
  ) {}

  toRouterDeps(): AppRouterBusinessDeps {
    return {
      leadsService: this.leadsService,
      leadImportService: this.leadImportService,
      leadMergesService: this.leadMergesService,
      leadAssignmentService: this.leadAssignmentService,
      pipelinesService: this.pipelinesService,
      tasksService: this.tasksService,
      dealsService: this.dealsService,
      companiesService: this.companiesService,
      contactsService: this.contactsService,
      activityService: this.activityService,
      dashboardService: this.dashboardService,
      tagsService: this.tagsService,
      notesService: this.notesService,
      customFieldsService: this.customFieldsService,
    };
  }
}

@Injectable()
export class TrpcCommunicationDeps {
  constructor(
    private readonly calendarService: CalendarService,
    private readonly calendarSyncService: CalendarSyncService,
    private readonly servicesService: ServicesService,
    private readonly telegramService: TelegramService,
    private readonly whatsAppService: WhatsAppService,
    private readonly whatsAppConnector: WhatsAppConnector,
    private readonly twilioWhatsAppService: TwilioWhatsAppService,
    private readonly twilioWhatsAppConnector: TwilioWhatsAppConnector,
    private readonly notificationsService: NotificationsService,
    private readonly emailService: EmailService,
    private readonly oauthConnectionsService: OAuthConnectionsService,
    private readonly emailTemplateService: EmailTemplateService,
  ) {}

  toRouterDeps(): AppRouterCommunicationDeps {
    return {
      calendarService: this.calendarService,
      calendarSyncService: this.calendarSyncService,
      servicesService: this.servicesService,
      telegramService: this.telegramService,
      whatsAppService: this.whatsAppService,
      whatsAppConnector: this.whatsAppConnector,
      twilioWhatsAppService: this.twilioWhatsAppService,
      twilioWhatsAppConnector: this.twilioWhatsAppConnector,
      notificationsService: this.notificationsService,
      emailService: this.emailService,
      oauthConnectionsService: this.oauthConnectionsService,
      emailTemplateService: this.emailTemplateService,
    };
  }
}

@Injectable()
export class TrpcAutomationDeps {
  constructor(
    private readonly workflowsService: WorkflowsService,
    private readonly automationsService: AutomationsService,
    private readonly jobsService: JobsService,
    private readonly leadImportService: LeadImportService,
    private readonly smartTriggersService: SmartTriggersService,
  ) {}

  toRouterDeps(): AppRouterAutomationDeps {
    return {
      workflowsService: this.workflowsService,
      automationsService: this.automationsService,
      jobsService: this.jobsService,
      leadImportService: this.leadImportService,
      smartTriggersService: this.smartTriggersService,
    };
  }
}

@Injectable()
export class TrpcPlatformDeps {
  constructor(
    private readonly usersService: UsersService,
    private readonly analyticsService: AnalyticsService,
    private readonly userManagementService: UserManagementService,
    private readonly auditLogsService: AuditLogsService,
    private readonly auditLogRetentionService: AuditLogRetentionService,
    private readonly auditLogSIEMService: AuditLogSIEMService,
    private readonly auditLogComplianceService: AuditLogComplianceService,
    private readonly rbacService: RbacService,
    private readonly apiKeyService: ApiKeyService,
    private readonly workflowOwnershipService: WorkflowOwnershipService,
    private readonly whiteLabelService: WhiteLabelService,
    private readonly pluginRegistryService: PluginRegistryService,
    private readonly ssoService: SSOService,
    private readonly encryptionService: EncryptionService,
    private readonly encryptionKeyService: EncryptionKeyService,
    private readonly stripeRouter: StripeRouter,
    private readonly platformAdminService: PlatformAdminService,
    private readonly circuitBreakerService: CircuitBreakerService,
  ) {}

  toRouterDeps(): AppRouterPlatformDeps {
    return {
      usersService: this.usersService,
      analyticsService: this.analyticsService,
      userManagementService: this.userManagementService,
      auditLogsService: this.auditLogsService,
      auditLogRetentionService: this.auditLogRetentionService,
      auditLogSIEMService: this.auditLogSIEMService,
      auditLogComplianceService: this.auditLogComplianceService,
      rbacService: this.rbacService,
      apiKeyService: this.apiKeyService,
      workflowOwnershipService: this.workflowOwnershipService,
      whiteLabelService: this.whiteLabelService,
      pluginRegistryService: this.pluginRegistryService,
      ssoService: this.ssoService,
      encryptionService: this.encryptionService,
      encryptionKeyService: this.encryptionKeyService,
      stripeRouter: this.stripeRouter,
      platformAdminService: this.platformAdminService,
      circuitBreakerService: this.circuitBreakerService,
    };
  }
}
