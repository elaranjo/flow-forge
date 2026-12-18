import { z } from 'zod';
import {
  createTRPCRouter,
  protectedProcedure,
  tenantGuard,
} from '../trpc/trpc';
import { InboxService, createInboxService } from './inbox.service';
import {
  MessageSyncService,
  createMessageSyncService,
} from './message-sync.service';
import {
  ConversationResolverService,
  createConversationResolver,
} from './conversation-resolver.service';
import type { PrismaService } from '../prisma/prisma.service';
import { WhatsAppConnector } from '../modules/whatsapp/whatsapp.connector';
import { TwilioWhatsAppConnector } from '../modules/twilio-whatsapp/twilio-whatsapp.connector';
import { ConfigService } from '@nestjs/config';
import { TelegramConnector as TelegramProviderConnector } from '../modules/telegram/telegram.connector';
import { InstagramConnector } from '../modules/instagram/instagram.connector';
import { currentProviderEnvironment } from '../modules/provider-activation/provider-activation.utils';

const salesIntegrationProviderSchema = z.enum(['GMAIL', 'MICROSOFT_365', 'META_WHATSAPP', 'TWILIO_WHATSAPP']);

// Helper to build an InboxService instance from TRPC context
function getInboxService(ctx: { prisma: any }): InboxService {
  const prismaService = ctx.prisma as unknown as PrismaService;
  const resolver = createConversationResolver(prismaService);
  const sync = createMessageSyncService(prismaService, resolver);
  return createInboxService(prismaService, sync);
}

export const inboxRouter = createTRPCRouter({
  getProviderActivations: protectedProcedure.use(tenantGuard).query(async ({ ctx }) => {
    if (!ctx.tenant) throw new Error('Tenant not found');
    const environment = currentProviderEnvironment();
    const [readiness, activations, tenant] = await Promise.all([
      environment ? ctx.prisma.providerEnvironmentReadiness.findMany({
        where: { environment },
        select: { provider: true, accepted: true, acceptanceVersion: true, blockedReason: true },
      }) : [],
      ctx.prisma.tenantProviderActivation.findMany({
        where: { tenantId: ctx.tenant.id },
        select: { provider: true, syncEnabled: true, sendEnabled: true, sequencesEnabled: true, acceptanceVersion: true, updatedAt: true },
      }),
      ctx.prisma.tenant.findUnique({ where: { id: ctx.tenant.id }, select: { salesWorkflowSettings: true } }),
    ]);
    const settings = (tenant?.salesWorkflowSettings ?? {}) as Record<string, unknown>;
    return {
      environment,
      providers: ['GMAIL', 'MICROSOFT_365', 'META_WHATSAPP', 'TWILIO_WHATSAPP'].map((provider) => {
        const readinessState = readiness.find((item: { provider: string }) => item.provider === provider) ?? { accepted: false, acceptanceVersion: null, blockedReason: environment ? 'Provider acceptance is not recorded for this environment' : 'APP_ENV must identify development, staging, or production' };
        const activation = activations.find((item: { provider: string }) => item.provider === provider) ?? { syncEnabled: false, sendEnabled: false, sequencesEnabled: false, acceptanceVersion: null, updatedAt: null };
        const accepted = readinessState.accepted === true && Boolean(readinessState.acceptanceVersion) && activation.acceptanceVersion === readinessState.acceptanceVersion;
        const emailRollout = provider === 'GMAIL' || provider === 'MICROSOFT_365';
        return {
          provider,
          readiness: readinessState,
          activation,
          effective: {
            syncEnabled: accepted && activation.syncEnabled && (!emailRollout || settings.emailSyncEnabled === true),
            sendEnabled: accepted && activation.sendEnabled && (!emailRollout || settings.emailSendingEnabled === true),
            sequencesEnabled: accepted && activation.sequencesEnabled && (!emailRollout || settings.salesSequencesEnabled === true),
          },
        };
      }),
    };
  }),

  updateProviderActivation: protectedProcedure.use(tenantGuard)
    .input(z.object({
      provider: salesIntegrationProviderSchema,
      syncEnabled: z.boolean(),
      sendEnabled: z.boolean(),
      sequencesEnabled: z.boolean(),
    }))
    .mutation(async ({ ctx, input }) => {
      if (!ctx.tenant || !ctx.user) throw new Error('Tenant and user are required');
      if (!['ROOT', 'ADMIN'].includes(ctx.user.role)) throw new Error('Only tenant administrators can change provider activation');
      if ((input.provider === 'META_WHATSAPP' || input.provider === 'TWILIO_WHATSAPP') && input.sequencesEnabled) throw new Error('Sales sequences are only supported for Gmail and Microsoft 365');
      if (input.sequencesEnabled && !input.sendEnabled) throw new Error('Enable provider sending before enabling sales sequences');
      const environment = currentProviderEnvironment();
      const enabling = input.syncEnabled || input.sendEnabled || input.sequencesEnabled;
      if (enabling && !environment) throw new Error('APP_ENV must identify development, staging, or production before providers can be activated');
      const readiness = environment ? await ctx.prisma.providerEnvironmentReadiness.findUnique({
        where: { provider_environment: { provider: input.provider, environment } },
      }) : null;
      if (enabling && (!readiness?.accepted || !readiness.acceptanceVersion || !readiness.evidenceReference || !readiness.configurationVerifiedAt || !readiness.connectionVerifiedAt)) {
        throw new Error(`Provider ${input.provider} is blocked in ${environment}: record verified configuration, connection, scopes, and acceptance evidence first`);
      }

      if (enabling) {
        if (input.sequencesEnabled && (input.provider === 'GMAIL' || input.provider === 'MICROSOFT_365')) {
          const tenantSettings = await ctx.prisma.tenant.findUnique({ where: { id: ctx.tenant.id }, select: { salesWorkflowSettings: true } });
          const settings = (tenantSettings?.salesWorkflowSettings ?? {}) as Record<string, unknown>;
          if (settings.salesSequencesEnabled !== true) throw new Error('Enable the tenant sales-sequence rollout before enabling provider sequences');
        }
        if (input.provider === 'GMAIL' || input.provider === 'MICROSOFT_365') {
          const mailboxProvider = input.provider === 'GMAIL' ? 'GOOGLE' : 'MICROSOFT';
          const mailbox = await ctx.prisma.emailMailbox.findFirst({
            where: { tenantId: ctx.tenant.id, provider: mailboxProvider, syncStatus: 'ACTIVE', disconnectedAt: null },
            select: { id: true, scopes: true },
          });
          const scopes = new Set<string>(mailbox?.scopes ?? []);
          const requiredScopes = input.provider === 'GMAIL'
            ? [ ...(input.syncEnabled ? ['https://www.googleapis.com/auth/gmail.readonly'] : []), ...((input.sendEnabled || input.sequencesEnabled) ? ['https://www.googleapis.com/auth/gmail.send'] : []) ]
            : [ ...(input.syncEnabled ? ['Mail.Read'] : []), ...((input.sendEnabled || input.sequencesEnabled) ? ['Mail.Send'] : []) ];
          const acceptedScopes = new Set<string>(readiness?.authorizedScopes ?? []);
          if (!mailbox || requiredScopes.some((scope) => !scopes.has(scope) || !acceptedScopes.has(scope))) {
            throw new Error(`Provider ${input.provider} requires an active mailbox with the scopes needed for the selected capabilities`);
          }
        } else if (input.provider === 'META_WHATSAPP') {
          const connection = await ctx.prisma.whatsAppConnection.findFirst({ where: { tenantId: ctx.tenant.id, active: true }, select: { id: true, accessToken: true, phoneNumberId: true } });
          if (!connection?.accessToken || !connection.phoneNumberId) throw new Error('Meta WhatsApp requires an active connection with a token and phone number');
        } else {
          const connection = await ctx.prisma.twilioWhatsAppConnection.findFirst({ where: { tenantId: ctx.tenant.id, active: true }, select: { id: true, accountSid: true, authToken: true, fromNumber: true } });
          if (!connection?.accountSid || !connection.authToken || !connection.fromNumber) throw new Error('Twilio WhatsApp requires an active connection with account credentials and a sender number');
        }
      }

      const emailMailboxProvider = input.provider === 'GMAIL' ? 'GOOGLE' : input.provider === 'MICROSOFT_365' ? 'MICROSOFT' : null;
      const result = await ctx.prisma.$transaction(async (transaction: any) => {
        const where = { tenantId_provider: { tenantId: ctx.tenant!.id, provider: input.provider } };
        const previous = await transaction.tenantProviderActivation.findUnique({ where });
        const before = previous ? { syncEnabled: previous.syncEnabled, sendEnabled: previous.sendEnabled, sequencesEnabled: previous.sequencesEnabled, acceptanceVersion: previous.acceptanceVersion } : { syncEnabled: false, sendEnabled: false, sequencesEnabled: false, acceptanceVersion: null };
        const activation = await transaction.tenantProviderActivation.upsert({
          where,
          create: { tenantId: ctx.tenant!.id, ...input, enabledByUserId: enabling ? ctx.user!.id : null, acceptanceVersion: enabling ? readiness?.acceptanceVersion ?? null : null },
          update: { ...input, enabledByUserId: enabling ? ctx.user!.id : null, acceptanceVersion: enabling ? readiness?.acceptanceVersion ?? null : null },
        });
        await transaction.providerActivationAudit.create({
          data: { tenantId: ctx.tenant!.id, activationId: activation.id, actorUserId: ctx.user!.id, provider: input.provider, environment, beforeState: before, afterState: { syncEnabled: activation.syncEnabled, sendEnabled: activation.sendEnabled, sequencesEnabled: activation.sequencesEnabled, acceptanceVersion: activation.acceptanceVersion } },
        });

        if (emailMailboxProvider && ((!input.sendEnabled || !input.sequencesEnabled) && (before.sendEnabled || before.sequencesEnabled))) {
          const mailboxes = await transaction.emailMailbox.findMany({ where: { tenantId: ctx.tenant!.id, provider: emailMailboxProvider }, select: { id: true } });
          const runs = await transaction.salesSequenceExecution.findMany({ where: { tenantId: ctx.tenant!.id, mailboxId: { in: mailboxes.map((mailbox: { id: string }) => mailbox.id) }, status: { in: ['QUEUED', 'RUNNING', 'PAUSED'] } }, select: { id: true, temporalWorkflowId: true } });
          if (runs.length) {
            const stopReason = 'PROVIDER_ACTIVATION_DISABLED';
            await transaction.salesSequenceExecution.updateMany({ where: { id: { in: runs.map((run: { id: string }) => run.id) }, status: { in: ['QUEUED', 'RUNNING', 'PAUSED'] } }, data: { status: 'CANCELLED', stopReason, completedAt: new Date() } });
            for (const run of runs) {
              if (!run.temporalWorkflowId) continue;
              const idempotencyKey = `${ctx.tenant!.id}:${run.id}:${stopReason}:cancel`;
              await transaction.temporalCommand.upsert({ where: { idempotencyKey }, create: { tenantId: ctx.tenant!.id, workflowId: run.temporalWorkflowId, commandType: 'SIGNAL', signalName: 'cancelSalesSequence', payload: { args: [] }, idempotencyKey }, update: {} });
            }
          }
        }
        return activation;
      });
      return result;
    }),

  getSalesWorkflowSettings: protectedProcedure.use(tenantGuard).query(async ({ ctx }) => {
    if (!ctx.tenant) throw new Error('Tenant not found');
    const tenant = await ctx.prisma.tenant.findUnique({ where: { id: ctx.tenant.id }, select: { salesWorkflowSettings: true } });
    const settings = (tenant?.salesWorkflowSettings ?? {}) as Record<string, unknown>;
    return {
      emailSyncEnabled: settings.emailSyncEnabled === true,
      emailSendingEnabled: settings.emailSendingEnabled === true,
      salesSequencesEnabled: settings.salesSequencesEnabled === true,
      dailyQueueEnabled: settings.dailyQueueEnabled === true,
      companySalesInsightsEnabled: settings.companySalesInsightsEnabled === true,
      companySalesActionsEnabled: settings.companySalesActionsEnabled === true,
    };
  }),
  updateSalesWorkflowSettings: protectedProcedure.use(tenantGuard)
    .input(z.object({ emailSyncEnabled: z.boolean(), emailSendingEnabled: z.boolean(), salesSequencesEnabled: z.boolean(), dailyQueueEnabled: z.boolean(), companySalesInsightsEnabled: z.boolean(), companySalesActionsEnabled: z.boolean() }))
    .mutation(async ({ ctx, input }) => {
      if (!ctx.tenant || !ctx.user) throw new Error('Tenant and user are required');
      if (!['ROOT', 'ADMIN', 'MANAGER'].includes(ctx.user.role)) throw new Error('Only tenant managers can change sales workflow settings');
      const previousTenant = await ctx.prisma.tenant.findUnique({ where: { id: ctx.tenant.id }, select: { salesWorkflowSettings: true } });
      const previous = (previousTenant?.salesWorkflowSettings ?? {}) as Record<string, unknown>;
      const stoppingSequences = (previous.salesSequencesEnabled === true && !input.salesSequencesEnabled) || (previous.emailSendingEnabled === true && !input.emailSendingEnabled);
      await ctx.prisma.$transaction(async (transaction) => {
        await transaction.tenant.update({ where: { id: ctx.tenant!.id }, data: { salesWorkflowSettings: { ...previous, ...input } } });
        if (!stoppingSequences) return;
        const runs = await transaction.salesSequenceExecution.findMany({
          where: { tenantId: ctx.tenant!.id, status: { in: ['QUEUED', 'RUNNING', 'PAUSED'] } },
          select: { id: true, temporalWorkflowId: true },
        });
        if (!runs.length) return;
        const stopReason = input.salesSequencesEnabled ? 'EMAIL_SENDING_DISABLED' : 'SEQUENCES_DISABLED';
        await transaction.salesSequenceExecution.updateMany({
          where: { id: { in: runs.map((run) => run.id) }, status: { in: ['QUEUED', 'RUNNING', 'PAUSED'] } },
          data: { status: 'CANCELLED', stopReason, completedAt: new Date() },
        });
        for (const run of runs) {
          if (!run.temporalWorkflowId) continue;
          await transaction.temporalCommand.upsert({
            where: { idempotencyKey: `${ctx.tenant!.id}:${run.id}:${stopReason}:cancel` },
            create: {
              tenantId: ctx.tenant!.id,
              workflowId: run.temporalWorkflowId,
              commandType: 'SIGNAL',
              signalName: 'cancelSalesSequence',
              payload: { args: [] },
              idempotencyKey: `${ctx.tenant!.id}:${run.id}:${stopReason}:cancel`,
            },
            update: {},
          });
        }
      });
      return input;
    }),
  listAssignees: protectedProcedure.use(tenantGuard).query(async ({ ctx }) => {
    if (!ctx.tenant) throw new Error('Tenant not found in context');
    return ctx.prisma.user.findMany({
      where: { tenantId: ctx.tenant.id },
      select: { id: true, name: true, email: true },
      orderBy: [{ name: 'asc' }, { email: 'asc' }],
    });
  }),
  listAssignmentGroups: protectedProcedure.use(tenantGuard).query(async ({ ctx }) => {
    if (!ctx.tenant) throw new Error('Tenant not found in context');
    return ctx.prisma.userGroup.findMany({ where: { tenantId: ctx.tenant.id }, select: { id: true, name: true }, orderBy: { name: 'asc' } });
  }),
  getInboundAssociation: protectedProcedure.use(tenantGuard)
    .input(z.object({ conversationId: z.string() }))
    .query(async ({ ctx, input }) => {
      if (!ctx.tenant) throw new Error('Tenant not found in context');
      const conversation = await ctx.prisma.conversation.findFirst({ where: { id: input.conversationId, tenantId: ctx.tenant.id }, select: { contactId: true, leadId: true, metadata: true } });
      if (!conversation) throw new Error('Conversation not found');
      const metadata = (conversation.metadata ?? {}) as Record<string, unknown>;
      const candidateContactIds = Array.isArray(metadata.candidateContactIds) ? metadata.candidateContactIds.filter((id): id is string => typeof id === 'string') : [];
      const candidateLeadIds = Array.isArray(metadata.candidateLeadIds) ? metadata.candidateLeadIds.filter((id): id is string => typeof id === 'string') : [];
      const [contacts, leads] = await Promise.all([
        candidateContactIds.length ? ctx.prisma.contact.findMany({ where: { id: { in: candidateContactIds }, tenantId: ctx.tenant.id }, select: { id: true, name: true } }) : [],
        candidateLeadIds.length ? ctx.prisma.lead.findMany({ where: { id: { in: candidateLeadIds }, tenantId: ctx.tenant.id }, select: { id: true, name: true, contactId: true } }) : [],
      ]);
      return { status: String(metadata.crmAssociationStatus ?? 'UNLINKED'), contactId: conversation.contactId, leadId: conversation.leadId, candidateContacts: contacts, candidateLeads: leads };
    }),
  associateInboundLead: protectedProcedure.use(tenantGuard)
    .input(z.object({ conversationId: z.string(), contactId: z.string().optional(), leadId: z.string().optional() }).refine((value) => value.contactId || value.leadId, 'Choose a contact or lead'))
    .mutation(async ({ ctx, input }) => {
      if (!ctx.tenant) throw new Error('Tenant not found in context');
      const conversation = await ctx.prisma.conversation.findFirst({ where: { id: input.conversationId, tenantId: ctx.tenant.id }, select: { metadata: true } });
      if (!conversation) throw new Error('Conversation not found');
      const contact = input.contactId ? await ctx.prisma.contact.findFirst({ where: { id: input.contactId, tenantId: ctx.tenant.id }, select: { id: true } }) : null;
      if (input.contactId && !contact) throw new Error('Contact not found in tenant');
      const lead = input.leadId ? await ctx.prisma.lead.findFirst({ where: { id: input.leadId, tenantId: ctx.tenant.id }, select: { id: true, contactId: true } }) : null;
      if (input.leadId && !lead) throw new Error('Lead not found in tenant');
      if (lead?.contactId && input.contactId && lead.contactId !== input.contactId) throw new Error('Lead does not belong to the selected contact');
      const metadata = (conversation.metadata ?? {}) as Record<string, unknown>;
      const resolvedContactId = input.contactId ?? lead?.contactId ?? null;
      const relatedLeads = resolvedContactId && !input.leadId
        ? await ctx.prisma.lead.findMany({ where: { tenantId: ctx.tenant.id, contactId: resolvedContactId }, select: { id: true } })
        : [];
      const resolvedLeadId = input.leadId ?? (relatedLeads.length === 1 ? relatedLeads[0].id : null);
      const remainingLeadIds = relatedLeads.length > 1 ? relatedLeads.map((candidate) => candidate.id) : [];
      const associationStatus = remainingLeadIds.length ? 'CONTACT_MATCHED_LEAD_AMBIGUOUS' : 'MATCHED_MANUAL';
      await ctx.prisma.conversation.update({
        where: { id: input.conversationId },
        data: {
          contactId: resolvedContactId,
          leadId: resolvedLeadId,
          metadata: { ...metadata, crmAssociationStatus: associationStatus, candidateContactIds: [], candidateLeadIds: remainingLeadIds },
        },
      });
      return { ok: true };
    }),
  createInboundLead: protectedProcedure.use(tenantGuard)
    .input(z.object({ conversationId: z.string(), name: z.string().trim().min(1).max(160), email: z.string().email().optional() }))
    .mutation(async ({ ctx, input }) => {
      if (!ctx.tenant) throw new Error('Tenant not found in context');
      const conversation = await ctx.prisma.conversation.findFirst({
        where: { id: input.conversationId, tenantId: ctx.tenant.id },
        select: { id: true, customerNumber: true, contactId: true, metadata: true },
      });
      if (!conversation) throw new Error('Conversation not found');
      const existingMetadata = (conversation.metadata ?? {}) as Record<string, unknown>;
      if (['AMBIGUOUS', 'CONTACT_MATCHED_LEAD_AMBIGUOUS', 'NEEDS_REVIEW'].includes(String(existingMetadata.crmAssociationStatus))) {
        throw new Error('Resolve the CRM association before creating a lead');
      }
      if (conversation.contactId) {
        const existingLead = await ctx.prisma.lead.findFirst({ where: { tenantId: ctx.tenant.id, contactId: conversation.contactId }, select: { id: true } });
        if (existingLead) throw new Error('Conversation is already linked to a lead');
      }
      const normalizedPhone = typeof conversation.customerNumber === 'string' ? conversation.customerNumber.replace(/\D/g, '') : '';
      const contacts = normalizedPhone
        ? await ctx.prisma.contact.findMany({ where: { tenantId: ctx.tenant.id, phone: { not: null } }, select: { id: true, phone: true } })
        : [];
      const matchingContacts = contacts.filter((contact: { id: string; phone: string | null }) => contact.phone?.replace(/\D/g, '') === normalizedPhone);
      if (matchingContacts.length > 1) throw new Error('Multiple contacts match this phone number; resolve the contact association first');
      const contact = matchingContacts[0]
        ? { id: matchingContacts[0].id }
        : await ctx.prisma.contact.create({ data: { tenantId: ctx.tenant.id, name: input.name, email: input.email, phone: normalizedPhone || null }, select: { id: true } });
      const lead = await ctx.prisma.lead.create({
        data: { tenantId: ctx.tenant.id, ownerId: ctx.user?.id ?? null, name: input.name, email: input.email ?? null, status: 'NEW', contactId: contact.id },
        select: { id: true, name: true },
      });
      await ctx.prisma.conversation.update({ where: { id: conversation.id }, data: {
        contactId: contact.id,
        leadId: lead.id,
        metadata: { ...existingMetadata, crmAssociationStatus: 'CREATED_FROM_INBOUND', candidateContactIds: [], candidateLeadIds: [] },
      } });
      await ctx.prisma.nextAction.upsert({
        where: { tenantId_sourceKey: { tenantId: ctx.tenant.id, sourceKey: `inbound-lead-follow-up:${conversation.id}` } },
        create: { tenantId: ctx.tenant.id, sourceKey: `inbound-lead-follow-up:${conversation.id}`, sourceType: 'LEAD_FOLLOW_UP', sourceId: lead.id, leadId: lead.id, conversationId: conversation.id, assigneeId: ctx.user?.id ?? null, title: 'Fazer acompanhamento do novo lead', description: 'Lead qualificado a partir de uma conversa inbound.', priority: 70, priorityReason: { reason: 'inbound_lead_created' }, dueAt: new Date() },
        update: { status: 'OPEN', completedAt: null, dueAt: new Date(), leadId: lead.id, conversationId: conversation.id },
      });
      return { contactId: contact.id, lead };
    }),
  getLeadConversations: protectedProcedure.use(tenantGuard)
    .input(z.object({ leadId: z.string() }))
    .query(async ({ ctx, input }) => {
      if (!ctx.tenant) throw new Error('Tenant not found in context');
      const lead = await ctx.prisma.lead.findFirst({ where: { id: input.leadId, tenantId: ctx.tenant.id }, select: { id: true } });
      if (!lead) throw new Error('Lead not found in tenant');
      return ctx.prisma.conversation.findMany({
        where: { tenantId: ctx.tenant.id, leadId: lead.id },
        select: {
          id: true,
          status: true,
          customerNumber: true,
          updatedAt: true,
          messages: { orderBy: { createdAt: 'desc' }, take: 1, select: { content: true, createdAt: true } },
        },
        orderBy: { updatedAt: 'desc' },
      });
    }),

  list: protectedProcedure
    .use(tenantGuard)
    .input(
      z.object({
        status: z.string().optional(),
        search: z.string().optional(),
        page: z.number().optional(),
        pageSize: z.number().optional(),
      }),
    )
    .query(async ({ ctx, input }) => {
      if (!ctx.tenant) {
        throw new Error('Tenant not found in context');
      }

      const inbox = getInboxService(ctx);

      return inbox.listConversations({
        tenantId: ctx.tenant.id,
        status: input.status as any,
        search: input.search,
        page: input.page,
        pageSize: input.pageSize,
      });
    }),

  getMessages: protectedProcedure
    .use(tenantGuard)
    .input(
      z.object({
        conversationId: z.string(),
        page: z.number().optional(),
        pageSize: z.number().optional(),
      }),
    )
    .query(async ({ ctx, input }) => {
      if (!ctx.tenant) {
        throw new Error('Tenant not found in context');
      }

      const inbox = getInboxService(ctx);

      return inbox.getConversationMessages({
        tenantId: ctx.tenant.id,
        conversationId: input.conversationId,
        page: input.page,
        pageSize: input.pageSize,
      });
    }),

  nextActions: protectedProcedure.use(tenantGuard)
    .input(z.object({ limit: z.number().int().min(1).max(100).optional() }).optional())
    .query(async ({ ctx, input }) => {
      if (!ctx.tenant || !ctx.user) throw new Error('Tenant or user not found in context');
      const tenant = await ctx.prisma.tenant.findUnique({ where: { id: ctx.tenant.id }, select: { salesWorkflowSettings: true } });
      if ((tenant?.salesWorkflowSettings as Record<string, unknown> | null)?.dailyQueueEnabled !== true) return [];
      const canManage = ['ROOT', 'ADMIN', 'MANAGER'].includes(ctx.user.role);
      return getInboxService(ctx).listNextActions({ tenantId: ctx.tenant.id, userId: ctx.user.id, limit: input?.limit, canManage });
    }),

  updateNextAction: protectedProcedure.use(tenantGuard)
    .input(z.object({ actionId: z.string(), operation: z.enum(['complete', 'snooze', 'assign']), dueAt: z.coerce.date().optional(), assigneeId: z.string().optional(), groupId: z.string().optional() }).refine((value) => value.operation !== 'snooze' || Boolean(value.dueAt), 'A due date is required to snooze an action').refine((value) => value.operation !== 'assign' || Boolean(value.assigneeId || value.groupId), 'Choose a user or a team to assign this action'))
    .mutation(({ ctx, input }) => {
      if (!ctx.tenant || !ctx.user) throw new Error('Tenant or user not found in context');
      const canManage = ['ROOT', 'ADMIN', 'MANAGER'].includes(ctx.user.role);
      return getInboxService(ctx).updateNextAction({ tenantId: ctx.tenant.id, userId: ctx.user.id, canManage, ...input });
    }),

  sendMessage: protectedProcedure
    .use(tenantGuard)
    .input(
      z.object({
        conversationId: z.string(),
        content: z.string().min(1),
        idempotencyKey: z.string().min(1).max(128),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      if (!ctx.tenant || !ctx.user) {
        throw new Error('Tenant or user not found in context');
      }

      const prisma = ctx.prisma as unknown as PrismaService;
      const resolver = createConversationResolver(prisma);
      const sync = createMessageSyncService(prisma, resolver);

      const tenantId = ctx.tenant.id;
      const agentId = ctx.user.id;

      // Resolve and validate the channel before recording a successful send.
      const convo = await prisma.conversation.findFirst({
        where: {
          id: input.conversationId,
          tenantId,
        },
        select: { customerNumber: true, controlMode: true, status: true, messages: { orderBy: { createdAt: 'desc' }, take: 1, select: { metadata: true } } },
      });

      if (!convo) {
        throw new Error('Conversation not found');
      }

      if (convo.status === 'CLOSED') throw new Error('Conversation is closed');
      if (convo.controlMode !== 'HUMAN') throw new Error('Conversation is controlled by the AI agent');
      const latestMetadata = (convo.messages[0]?.metadata ?? {}) as Record<string, unknown>;
      const channel = String(latestMetadata.channel ?? '').toLowerCase();
      const recipient = convo.customerNumber;
      if (!recipient) throw new Error('Conversation has no channel recipient');

      let providerMessageId: string | undefined;
      let deliveryStatus: 'SENT' | 'FAILED' | 'UNKNOWN' = 'FAILED';
      let resolvedChannelProvider = String(latestMetadata.channelProvider ?? '').toUpperCase();
      const idempotencyKey = input.idempotencyKey;
      let outgoingAttempt: Awaited<ReturnType<typeof sync.createOutgoingAttempt>>['message'] | undefined;
      let reusedAttempt: typeof outgoingAttempt;

      if (channel === 'whatsapp' && prisma.message?.findUnique) {
        const existing = await prisma.message.findUnique({
          where: { tenantId_providerIdempotencyKey: { tenantId, providerIdempotencyKey: idempotencyKey } },
        });
        if (existing) {
          if (existing.conversationId !== input.conversationId || existing.content !== input.content) {
            throw new Error('Idempotency key was already used for a different message');
          }
          const storedStatus = String((existing.metadata as Record<string, unknown> | null)?.deliveryStatus ?? 'UNKNOWN');
          const status: 'SENT' | 'FAILED' | 'UNKNOWN' = storedStatus === 'SENT' ? 'SENT' : storedStatus === 'FAILED' ? 'FAILED' : 'UNKNOWN';
          return { ok: status === 'SENT', deliveryStatus: status, message: existing };
        }
        if (prisma.message.findMany) {
          const recentSameContent = await prisma.message.findMany({
            where: { tenantId, conversationId: input.conversationId, sender: 'AGENT', content: input.content },
            orderBy: { createdAt: 'desc' },
            take: 20,
          });
          const unresolved = recentSameContent.find((message: any) => {
            const metadata = message.metadata as Record<string, unknown> | null;
            const status = metadata?.deliveryStatus;
            return metadata?.channelProvider === resolvedChannelProvider && (status === 'SENDING' || status === 'UNKNOWN');
          });
          if (unresolved) return { ok: false, deliveryStatus: 'UNKNOWN' as const, message: unresolved };
        }
      }
      try {
      if (channel === 'telegram') {
        const telegramConn = await prisma.telegramConnection.findFirst({ where: { tenantId, active: true } });
        if (!telegramConn) throw new Error('No active Telegram connection for tenant');
        const sent = await new TelegramProviderConnector(prisma).sendMessage({ tenantId, chatId: recipient, text: input.content });
        if (!sent.success) throw new Error(sent.error || 'Telegram message could not be sent');
        deliveryStatus = 'SENT';
        providerMessageId = sent.messageId?.toString();
      } else if (channel === 'whatsapp') {
        const twilio = new TwilioWhatsAppConnector(prisma, new ConfigService() as any);
        const sendViaTwilio = async () => {
          const twilioConfig = await prisma.twilioWhatsAppConnection.findFirst({ where: { tenantId, active: true } });
          if (!twilioConfig) throw new Error('The WhatsApp conversation came through Twilio, but no active Twilio connection is available');
          const attempt = await sync.createOutgoingAttempt({ tenantId, conversationId: input.conversationId, senderId: agentId, content: input.content, idempotencyKey, metadata: { channel, channelProvider: 'TWILIO', userId: agentId } });
          outgoingAttempt = attempt.message;
          if (!attempt.created) { reusedAttempt = attempt.message; return; }
          const sent = await twilio.sendMessage({ tenantId, to: recipient, text: input.content });
          deliveryStatus = sent.deliveryStatus ?? (sent.success ? 'SENT' : 'FAILED');
          if (!sent.success) throw new Error(sent.error || 'WhatsApp message could not be sent');
          providerMessageId = sent.messageSid;
        };
        const sendViaMeta = async () => {
          const metaConfig = await prisma.whatsAppConnection.findFirst({ where: { tenantId, active: true }, select: { id: true } });
          if (!metaConfig) throw new Error('The WhatsApp conversation came through Meta, but no active Meta connection is available');
          const attempt = await sync.createOutgoingAttempt({ tenantId, conversationId: input.conversationId, senderId: agentId, content: input.content, idempotencyKey, metadata: { channel, channelProvider: 'META', userId: agentId } });
          outgoingAttempt = attempt.message;
          if (!attempt.created) { reusedAttempt = attempt.message; return; }
          const metaResult = await new WhatsAppConnector(prisma).sendMessage({ tenantId, to: recipient, text: input.content });
          deliveryStatus = metaResult.deliveryStatus ?? (metaResult.success ? 'SENT' : 'FAILED');
          if (!metaResult.success) throw new Error(metaResult.error || 'WhatsApp message could not be sent');
          providerMessageId = metaResult.messageId;
        };
        if (resolvedChannelProvider === 'TWILIO') {
          await sendViaTwilio();
        } else if (resolvedChannelProvider === 'META') {
          await sendViaMeta();
        } else if (!resolvedChannelProvider) {
          const [twilioConfig, metaConfig] = await Promise.all([
            prisma.twilioWhatsAppConnection.findFirst({ where: { tenantId, active: true }, select: { id: true } }),
            prisma.whatsAppConnection.findFirst({ where: { tenantId, active: true }, select: { id: true } }),
          ]);
          if (Boolean(twilioConfig) === Boolean(metaConfig)) {
            throw new Error(twilioConfig ? 'WhatsApp provider is ambiguous for this conversation; new inbound messages must include provider metadata' : 'No active WhatsApp connection for tenant');
          }
          if (twilioConfig) {
            resolvedChannelProvider = 'TWILIO';
            await sendViaTwilio();
          } else {
            resolvedChannelProvider = 'META';
            await sendViaMeta();
          }
        } else {
          throw new Error(`Unsupported WhatsApp provider: ${resolvedChannelProvider}`);
        }
      } else if (channel === 'instagram') {
        const sent = await new InstagramConnector(prisma).sendMessage({ tenantId, recipientId: recipient, text: input.content });
        if (!sent.success) throw new Error(sent.error || 'Instagram message could not be sent');
        deliveryStatus = 'SENT';
        providerMessageId = sent.messageId;
      } else {
        throw new Error(`Sending messages through ${channel || 'unknown'} is not supported in this inbox`);
      }
      } catch (error) {
        if (outgoingAttempt) {
          const provider = resolvedChannelProvider === 'TWILIO' ? 'TWILIO_WHATSAPP' : 'META_WHATSAPP';
          const message = await sync.updateOutgoingAttempt({ messageId: outgoingAttempt.id, tenantId, provider, deliveryStatus, error: error instanceof Error ? error.message : String(error) });
          return { ok: false, deliveryStatus, message };
        }
        await sync.recordOutgoing({ tenantId, conversationId: input.conversationId, sender: 'AGENT', content: input.content, metadata: { userId: agentId, channel, ...(channel === 'whatsapp' ? { channelProvider: resolvedChannelProvider } : {}), deliveryStatus: channel === 'whatsapp' ? deliveryStatus : 'FAILED' } });
        throw error;
      }

      if (reusedAttempt) {
        const storedStatus = String((reusedAttempt.metadata as Record<string, unknown> | null)?.deliveryStatus ?? 'UNKNOWN');
        const status: 'SENT' | 'FAILED' | 'UNKNOWN' = storedStatus === 'SENT' ? 'SENT' : storedStatus === 'FAILED' ? 'FAILED' : 'UNKNOWN';
        return { ok: status === 'SENT', deliveryStatus: status, message: reusedAttempt };
      }

      if (outgoingAttempt) {
        const provider = resolvedChannelProvider === 'TWILIO' ? 'TWILIO_WHATSAPP' : 'META_WHATSAPP';
        const message = await sync.updateOutgoingAttempt({ messageId: outgoingAttempt.id, tenantId, provider, deliveryStatus, providerMessageId });
        return { ok: deliveryStatus === 'SENT', deliveryStatus, message };
      }

      const message = await sync.recordOutgoing({
        tenantId, conversationId: input.conversationId, sender: 'AGENT', content: input.content,
        metadata: { userId: agentId, channel, ...(channel === 'whatsapp' ? { channelProvider: resolvedChannelProvider } : {}), providerMessageId, deliveryStatus: channel === 'whatsapp' ? deliveryStatus : 'SENT' },
      });

      return { ok: true, message };
    }),

  takeOver: protectedProcedure
    .use(tenantGuard)
    .input(z.object({ conversationId: z.string() }))
    .mutation(async ({ ctx, input }) => {
      if (!ctx.tenant || !ctx.user) {
        throw new Error('Tenant or user not found in context');
      }

      const inbox = getInboxService(ctx);

      await inbox.takeOverConversation({
        tenantId: ctx.tenant.id,
        conversationId: input.conversationId,
        agentId: ctx.user.id,
      });

      return { ok: true };
    }),

  release: protectedProcedure
    .use(tenantGuard)
    .input(z.object({ conversationId: z.string() }))
    .mutation(async ({ ctx, input }) => {
      if (!ctx.tenant || !ctx.user) {
        throw new Error('Tenant or user not found in context');
      }

      const inbox = getInboxService(ctx);

      await inbox.releaseConversation({
        tenantId: ctx.tenant.id,
        conversationId: input.conversationId,
        agentId: ctx.user.id,
      });

      return { ok: true };
    }),

  close: protectedProcedure
    .use(tenantGuard)
    .input(z.object({ conversationId: z.string() }))
    .mutation(async ({ ctx, input }) => {
      if (!ctx.tenant) {
        throw new Error('Tenant not found in context');
      }

      const inbox = getInboxService(ctx);

      await inbox.closeConversation({
        tenantId: ctx.tenant.id,
        conversationId: input.conversationId,
      });

      return { ok: true };
    }),

  handoverToAI: protectedProcedure
    .use(tenantGuard)
    .input(z.object({ conversationId: z.string() }))
    .mutation(async ({ ctx, input }) => {
      if (!ctx.tenant) {
        throw new Error('Tenant not found in context');
      }

      const inbox = getInboxService(ctx);

      await inbox.handoverToAI({
        tenantId: ctx.tenant.id,
        conversationId: input.conversationId,
      });

      return { ok: true };
    }),

  assignAgent: protectedProcedure
    .use(tenantGuard)
    .input(z.object({
      conversationId: z.string(),
      agentId: z.string().nullable().optional(),
      assigneeId: z.string().nullable().optional(),
      groupId: z.string().nullable().optional(),
    }))
    .mutation(async ({ ctx, input }) => {
      if (!ctx.tenant) {
        throw new Error('Tenant not found in context');
      }

      const conversation = await ctx.prisma.conversation.findFirst({
        where: { id: input.conversationId, tenantId: ctx.tenant.id },
      });
      if (!conversation) throw new Error('Conversation not found');

      const assigneeId = input.assigneeId ?? null;
      const groupId = input.groupId ?? null;
      if (assigneeId && groupId) throw new Error('Choose either a seller or a team for assignment');
      if (assigneeId) {
        const member = await ctx.prisma.user.findFirst({ where: { id: assigneeId, tenantId: ctx.tenant.id }, select: { id: true } });
        if (!member) throw new Error('Assignee not found in tenant');
      }
      const group = groupId ? await ctx.prisma.userGroup.findFirst({ where: { id: groupId, tenantId: ctx.tenant.id }, select: { id: true, name: true } }) : null;
      if (groupId && !group) throw new Error('Assignment group not found in tenant');
      if (input.agentId) {
        const agent = await ctx.prisma.agent.findFirst({ where: { id: input.agentId, tenantId: ctx.tenant.id }, select: { id: true } });
        if (!agent) throw new Error('Agent not found in tenant');
      }
      await ctx.prisma.conversation.update({
        where: { id: input.conversationId },
        data: { agentId: input.agentId ?? undefined, assigneeId, assignedGroupId: groupId, ...(assigneeId || groupId ? { controlMode: 'HUMAN', status: 'PENDING' } : {}) },
      });

      if (assigneeId || groupId) {
        await ctx.prisma.nextAction.upsert({
          where: { tenantId_sourceKey: { tenantId: ctx.tenant.id, sourceKey: `conversation-handoff:${input.conversationId}` } },
          create: { tenantId: ctx.tenant.id, sourceKey: `conversation-handoff:${input.conversationId}`, sourceType: 'CONVERSATION_HANDOFF', sourceId: input.conversationId, conversationId: input.conversationId, assigneeId, assignedGroupId: groupId, title: 'Responder à conversa encaminhada', description: 'A conversa foi encaminhada para atendimento humano.', priority: 100, priorityReason: { reason: 'human_handoff' }, dueAt: new Date() },
          update: { status: 'OPEN', assigneeId, assignedGroupId: groupId, dueAt: new Date(), completedAt: null },
        });
      }

      const inbox = getInboxService(ctx);
      (inbox as any).emitConversationStatusEvent({ tenantId: ctx.tenant.id, conversationId: input.conversationId, status: assigneeId || groupId ? 'PENDING' : conversation.status, assignedTo: assigneeId ? { id: assigneeId } : undefined, metadata: { handover: Boolean(assigneeId || groupId), assignedGroupId: group?.id ?? null, assignedGroupName: group?.name ?? null } });

      return { ok: true };
    }),
});

export type InboxRouter = typeof inboxRouter;
