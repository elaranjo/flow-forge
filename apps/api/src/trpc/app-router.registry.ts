import { createTRPCRouter } from './trpc';
import { authRouter } from '../modules/auth/auth.router';
import { createUsersRouter } from '../modules/users/users.router';
import { createLeadsRouter } from '../modules/leads/leads.router';
import { LeadImportService } from '../modules/leads/leads.import.service';
import { LeadMergesService } from '../modules/leads/lead-merges.service';
import { LeadAssignmentService } from '../modules/leads/lead-assignment.service';
import { createPipelinesRouter } from '../modules/pipelines/pipelines.router';
import { createTasksRouter } from '../modules/tasks/tasks.router';
import { createDealsRouter } from '../modules/deals/deals.router';
import { webhooksRouter } from '../modules/webhooks/webhooks.router';
import { createWorkflowsRouter } from '../modules/workflows/workflows.router';
import { tenantRouter } from '../modules/tenant/tenant.router';
import { companiesRouter } from '../modules/companies/companies.router';
import { contactsRouter } from '../modules/contacts/contacts.router';
import { activityRouter } from '../modules/activity/activity.router';
import { createDashboardRouter } from '../modules/dashboard/dashboard.router';
import { createTagsRouter } from '../modules/tags/tags.router';
import { createNotesRouter } from '../modules/notes/notes.router';
import { createCustomFieldsRouter } from '../modules/custom-fields/custom-fields.router';
import { createAdminRouter } from '../modules/admin/admin.router';
import { CircuitBreakerService } from '../common/circuit-breaker/circuit-breaker.service';
import { UsersService } from '../modules/users/users.service';
import { LeadsService } from '../modules/leads/leads.service';
import { PipelinesService } from '../modules/pipelines/pipelines.service';
import { TasksService } from '../modules/tasks/tasks.service';
import { DealsService } from '../modules/deals/deals.service';
import { WorkflowsService } from '../modules/workflows/workflows.service';
import { CompaniesService } from '../modules/companies/companies.service';
import { ContactsService } from '../modules/contacts/contacts.service';
import { ActivityService } from '../modules/activity/activity.service';
import { DashboardService } from '../modules/dashboard/dashboard.service';
import { TagsService } from '../modules/tags/tags.service';
import { NotesService } from '../modules/notes/notes.service';
import { CustomFieldsService } from '../modules/custom-fields/custom-fields.service';
import { CalendarService, createCalendarRouter } from '../modules/calendar/index';
import { CalendarSyncService } from '../modules/calendar/calendar-sync.service';
import { createServicesRouter, ServicesService } from '../modules/services';
import { createTelegramRouter } from '../modules/telegram/telegram.router';
import { TelegramService } from '../modules/telegram/telegram.service';
import { createWhatsAppRouter } from '../modules/whatsapp/whatsapp.router';
import { WhatsAppService } from '../modules/whatsapp/whatsapp.service';
import { WhatsAppConnector } from '../modules/whatsapp/whatsapp.connector';
import { createTwilioWhatsAppRouter } from '../modules/twilio-whatsapp/twilio-whatsapp.router';
import { TwilioWhatsAppService } from '../modules/twilio-whatsapp/twilio-whatsapp.service';
import { TwilioWhatsAppConnector } from '../modules/twilio-whatsapp/twilio-whatsapp.connector';
import { inboxRouter } from '../inbox/inbox.router';
import { createNotificationsRouter, NotificationsService } from '../modules/notifications';
import { createAnalyticsRouter } from '../modules/analytics/analytics.router';
import { AnalyticsService } from '../modules/analytics/analytics.service';
import { createEmailRouter } from '../modules/email/email.router';
import { EmailService } from '../modules/email/email.service';
import { emailMailboxRouter } from '../modules/email-mailbox/email-mailbox.router';
import { salesSequencesRouter } from '../modules/sales-sequences/sales-sequences.router';
import { createAutomationsRouter } from '../modules/automations/automations.router';
import { AutomationsService } from '../modules/automations/automations.service';
import { createJobsRouter } from '../modules/jobs/jobs.router';
import { JobsService } from '../modules/jobs/jobs.service';
import { UserManagementService } from '../modules/user-management/user-management.service';
import { createUserManagementRouter } from '../modules/user-management/user-management.router';
import { SmartTriggersService } from '../modules/smart-triggers/smart-triggers.service';
import { SmartTriggersRouter } from '../modules/smart-triggers/smart-triggers.router';
import { AuditLogsService } from '../modules/audit-logs/audit-logs.service';
import { createAuditLogsRouter } from '../modules/audit-logs/audit-logs.router';
import { AuditLogRetentionService } from '../modules/audit-logs/audit-log-retention.service';
import { AuditLogSIEMService } from '../modules/audit-logs/audit-log-siem.service';
import { AuditLogComplianceService } from '../modules/audit-logs/audit-log-compliance.service';
import { RbacService } from '../modules/rbac/rbac.service';
import { createRbacRouter } from '../modules/rbac/rbac.router';
import { ApiKeyService } from '../modules/rbac/api-key.service';
import { createApiKeyRouter } from '../modules/rbac/api-key.router';
import { WhiteLabelService } from '../modules/white-label/white-label.service';
import { createWhiteLabelRouter } from '../modules/white-label/white-label.router';
import { createPluginsRouter } from '../modules/plugins/plugins.router';
import { PluginRegistryService } from '../modules/plugins/plugin-registry.service';
import { createSSORouter } from '../modules/sso/sso.router';
import { SSOService } from '../modules/sso/sso.service';
import { createSecurityRouter } from '../modules/security/security.router';
import { EncryptionService } from '../modules/security/encryption.service';
import { EncryptionKeyService } from '../modules/security/encryption-key.service';
import { WorkflowOwnershipService } from '../modules/workflows/workflow-ownership.service';
import { createWorkflowOwnershipRouter } from '../modules/workflows/workflow-ownership.router';
import { StripeRouter } from '../modules/stripe/stripe.router';
import { createPlatformAdminRouter } from '../modules/platform-admin/platform-admin.router';
import { PlatformAdminService } from '../modules/platform-admin/platform-admin.service';
import { OAuthConnectionsService } from '../modules/oauth-connections/oauth-connections.service';
import { createOAuthConnectionsRouter } from '../modules/oauth-connections/oauth-connections.router';
import { createEmailTemplateRouter } from '../modules/email-template/email-template.router';
import type { EmailTemplateService } from '../modules/email-template/email-template.service';

export interface AppRouterBusinessDeps {
  leadsService: LeadsService;
  leadImportService: LeadImportService;
  leadMergesService: LeadMergesService;
  leadAssignmentService: LeadAssignmentService;
  pipelinesService: PipelinesService;
  tasksService: TasksService;
  dealsService: DealsService;
  companiesService: CompaniesService;
  contactsService: ContactsService;
  activityService: ActivityService;
  dashboardService: DashboardService;
  tagsService: TagsService;
  notesService: NotesService;
  customFieldsService: CustomFieldsService;
}

export interface AppRouterCommunicationDeps {
  calendarService: CalendarService;
  calendarSyncService: CalendarSyncService;
  servicesService: ServicesService;
  telegramService: TelegramService;
  whatsAppService: WhatsAppService;
  whatsAppConnector: WhatsAppConnector;
  twilioWhatsAppService: TwilioWhatsAppService;
  twilioWhatsAppConnector: TwilioWhatsAppConnector;
  notificationsService: NotificationsService;
  emailService: EmailService;
  oauthConnectionsService: OAuthConnectionsService;
  emailTemplateService: EmailTemplateService;
}

export interface AppRouterAutomationDeps {
  workflowsService: WorkflowsService;
  automationsService: AutomationsService;
  jobsService: JobsService;
  leadImportService: LeadImportService;
  smartTriggersService: SmartTriggersService;
}

export interface AppRouterPlatformDeps {
  usersService: UsersService;
  analyticsService: AnalyticsService;
  userManagementService: UserManagementService;
  pluginRegistryService: PluginRegistryService;
  ssoService: SSOService;
  auditLogsService: AuditLogsService;
  auditLogRetentionService: AuditLogRetentionService;
  auditLogSIEMService: AuditLogSIEMService;
  auditLogComplianceService: AuditLogComplianceService;
  rbacService: RbacService;
  apiKeyService: ApiKeyService;
  workflowOwnershipService: WorkflowOwnershipService;
  whiteLabelService: WhiteLabelService;
  encryptionService: EncryptionService;
  encryptionKeyService: EncryptionKeyService;
  stripeRouter: StripeRouter;
  platformAdminService: PlatformAdminService;
  circuitBreakerService: CircuitBreakerService;
}

export interface AppRouterRegistryDeps {
  platform: AppRouterPlatformDeps;
  business: AppRouterBusinessDeps;
  communication: AppRouterCommunicationDeps;
  automation: AppRouterAutomationDeps;
}

function buildBusinessRouters(deps: AppRouterBusinessDeps) {
  return {
    leads: createLeadsRouter(deps.leadsService, deps.leadImportService, deps.leadMergesService, deps.leadAssignmentService),
    pipelines: createPipelinesRouter(deps.pipelinesService),
    tasks: createTasksRouter(deps.tasksService),
    deals: createDealsRouter(deps.dealsService),
    companies: companiesRouter(deps.companiesService),
    contacts: contactsRouter(deps.contactsService),
    activity: activityRouter(deps.activityService),
    dashboard: createDashboardRouter(deps.dashboardService),
    tags: createTagsRouter(deps.tagsService),
    notes: createNotesRouter(deps.notesService),
    customFields: createCustomFieldsRouter(deps.customFieldsService),
  };
}

function buildCommunicationRouters(deps: AppRouterCommunicationDeps) {
  return {
    calendar: createCalendarRouter(deps.calendarService, deps.calendarSyncService, deps.servicesService),
    services: createServicesRouter(deps.servicesService),
    telegram: createTelegramRouter(deps.telegramService),
    whatsapp: createWhatsAppRouter(deps.whatsAppService, deps.whatsAppConnector),
    twilioWhatsapp: createTwilioWhatsAppRouter(
      deps.twilioWhatsAppService,
      deps.twilioWhatsAppConnector,
    ),
    inbox: inboxRouter,
    notifications: createNotificationsRouter(deps.notificationsService),
    email: createEmailRouter(deps.emailService),
    emailMailbox: emailMailboxRouter,
    oauthConnections: createOAuthConnectionsRouter(deps.oauthConnectionsService),
    emailTemplate: createEmailTemplateRouter(deps.emailTemplateService),
  };
}

function buildAutomationRouters(deps: AppRouterAutomationDeps) {
  return {
    workflows: createWorkflowsRouter(deps.workflowsService),
    salesSequences: salesSequencesRouter,
    automations: createAutomationsRouter(deps.automationsService),
    jobs: createJobsRouter(deps.jobsService, deps.leadImportService),
    smartTriggers: new SmartTriggersRouter(deps.smartTriggersService).smartTriggersRouter,
  };
}

function buildPlatformRouters(deps: AppRouterPlatformDeps) {
  return {
    auth: authRouter,
    admin: createAdminRouter(deps.circuitBreakerService),
    users: createUsersRouter(deps.usersService),
    webhooks: webhooksRouter,
    tenant: tenantRouter,
    analytics: createAnalyticsRouter(deps.analyticsService),
    userManagement: createUserManagementRouter(deps.userManagementService),
    auditLogs: createAuditLogsRouter(
      deps.auditLogsService,
      deps.auditLogRetentionService,
      deps.auditLogSIEMService,
      deps.auditLogComplianceService,
    ),
    rbac: createRbacRouter(deps.rbacService),
    apiKey: createApiKeyRouter(deps.apiKeyService),
    workflowOwnership: createWorkflowOwnershipRouter(deps.workflowOwnershipService),
    whiteLabel: createWhiteLabelRouter(deps.whiteLabelService),
    plugins: createPluginsRouter(deps.pluginRegistryService),
    sso: createSSORouter(deps.ssoService),
    security: createSecurityRouter(deps.encryptionService, deps.encryptionKeyService),
    stripe: deps.stripeRouter.createRouter(),
    platformAdmin: createPlatformAdminRouter(deps.platformAdminService),
  };
}

export function buildAppRouter(deps: AppRouterRegistryDeps) {
  return createTRPCRouter({
    ...buildPlatformRouters(deps.platform),
    ...buildBusinessRouters(deps.business),
    ...buildCommunicationRouters(deps.communication),
    ...buildAutomationRouters(deps.automation),
  });
}
