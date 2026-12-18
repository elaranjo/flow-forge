import { AuthModule } from './modules/auth/auth.module';
import { SupportModule } from './modules/support/support.module';
import { PrivacyModule } from './modules/privacy/privacy.module';
import { UsersModule } from './modules/users/users.module';
import { LeadsModule } from './modules/leads/leads.module';
import { PipelinesModule } from './modules/pipelines/pipelines.module';
import { TasksModule } from './modules/tasks/tasks.module';
import { DealsModule } from './modules/deals/deals.module';
import { WebhooksModule } from './modules/webhooks/webhooks.module';
import { WorkflowsModule } from './modules/workflows/workflows.module';
import { CompaniesModule } from './modules/companies/companies.module';
import { ContactsModule } from './modules/contacts/contacts.module';
import { ActivityModule } from './modules/activity/activity.module';
import { TenantModule } from './modules/tenant/tenant.module';
import { DashboardModule } from './modules/dashboard/dashboard.module';
import { TagsModule } from './modules/tags/tags.module';
import { NotesModule } from './modules/notes/notes.module';
import { CustomFieldsModule } from './modules/custom-fields/custom-fields.module';
import { MessageSyncModule } from './modules/message-sync/message-sync.module';
import { TelegramModule } from './modules/telegram/telegram.module';
import { WhatsAppModule } from './modules/whatsapp/whatsapp.module';
import { InstagramModule } from './modules/instagram/instagram.module';
import { TwilioWhatsAppModule } from './modules/twilio-whatsapp/twilio-whatsapp.module';
import { CalendarModule } from './modules/calendar/calendar.module';
import { ServicesModule } from './modules/services/services.module';
import { NotificationsModule } from './modules/notifications/notifications.module';
import { AnalyticsModule } from './modules/analytics/analytics.module';
import { EmailModule } from './modules/email/email.module';
import { MessagingModule } from './messaging/messaging.module';
import { UserManagementModule } from './modules/user-management/user-management.module';
import { SmartTriggersModule } from './modules/smart-triggers/smart-triggers.module';
import { AutomationsModule } from './modules/automations/automations.module';
import { JobsModule } from './modules/jobs/jobs.module';
import { AuditLogsModule } from './modules/audit-logs/audit-logs.module';
import { RbacModule } from './modules/rbac/rbac.module';
import { WhiteLabelModule } from './modules/white-label/white-label.module';
import { PluginsModule } from './modules/plugins/plugins.module';
import { SSOModule } from './modules/sso/sso.module';
import { SecurityModule } from './modules/security/security.module';
import { StripeModule } from './stripe/stripe.module';
import { PlatformAdminModule } from './modules/platform-admin/platform-admin.module';
import { OAuthConnectionsModule } from './modules/oauth-connections/oauth-connections.module';
import { EmailMailboxModule } from './modules/email-mailbox/email-mailbox.module';
import { SalesSequencesModule } from './modules/sales-sequences/sales-sequences.module';
import { EmailTemplateModule } from './modules/email-template/email-template.module';
import { CostTrackingModule } from './modules/billing/cost-tracking.module';
import { HealthModule } from './modules/health/health.module';
import { QueueModule } from './queue/queue.module';
import { BullBoardConfigModule } from './queue/bull-board.module';
import { PrismaModule } from './prisma/prisma.module';

export const PLATFORM_IMPORTS = [PrismaModule, AuthModule, TenantModule, SupportModule, PrivacyModule] as const;

export const CRM_IMPORTS = [
  UsersModule,
  LeadsModule,
  PipelinesModule,
  TasksModule,
  DealsModule,
  CompaniesModule,
  ContactsModule,
  ActivityModule,
  DashboardModule,
  TagsModule,
  NotesModule,
  CustomFieldsModule,
] as const;

export const COMMUNICATION_IMPORTS = [
  CalendarModule,
  ServicesModule,
  TelegramModule,
  WhatsAppModule,
  InstagramModule,
  TwilioWhatsAppModule,
  NotificationsModule,
  AnalyticsModule,
  EmailModule,
  EmailMailboxModule,
  UserManagementModule,
  OAuthConnectionsModule,
  MessageSyncModule,
  MessagingModule,
  EmailTemplateModule,
] as const;

export const AUTOMATION_IMPORTS = [
  WorkflowsModule,
  SalesSequencesModule,
  AutomationsModule,
  JobsModule,
  SmartTriggersModule,
  QueueModule,
  BullBoardConfigModule,
] as const;

export const GOVERNANCE_IMPORTS = [
  WebhooksModule,
  AuditLogsModule,
  RbacModule,
  WhiteLabelModule,
  PluginsModule,
  SSOModule,
  SecurityModule,
  StripeModule,
  PlatformAdminModule,
  CostTrackingModule,
  HealthModule,
] as const;
