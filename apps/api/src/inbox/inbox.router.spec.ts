import { inboxRouter } from './inbox.router';
import { t } from '../trpc/trpc';
import { MessageSyncService } from './message-sync.service';
import { WhatsAppConnector } from '../modules/whatsapp/whatsapp.connector';
import { TwilioWhatsAppConnector } from '../modules/twilio-whatsapp/twilio-whatsapp.connector';
import { eventBus } from '../realtime/event-bus';
import { TelegramConnector } from '../modules/telegram/telegram.connector';
import { InstagramConnector } from '../modules/instagram/instagram.connector';

describe('InboxRouter.sendMessage', () => {
  afterEach(() => jest.restoreAllMocks());

  const createCaller = (channelProvider: string, options: { twilio?: boolean; meta?: boolean; telegram?: boolean; existingMessage?: Record<string, unknown>; unresolvedMessages?: Record<string, unknown>[] } = {}, channel = 'whatsapp') => {
    const prisma = {
      conversation: {
        findFirst: jest.fn().mockResolvedValue({
          customerNumber: '+15551234567',
          controlMode: 'HUMAN',
          status: 'PENDING',
          messages: [{ metadata: { channel, channelProvider } }],
        }),
      },
      telegramConnection: { findFirst: jest.fn().mockResolvedValue(options.telegram ? { id: 'telegram-connection' } : null) },
      twilioWhatsAppConnection: {
        findFirst: jest.fn().mockResolvedValue(options.twilio ? { id: 'twilio-connection' } : null),
      },
      whatsAppConnection: {
        findFirst: jest.fn().mockResolvedValue(options.meta ? { id: 'meta-connection' } : null),
      },
      message: {
        findUnique: jest.fn().mockResolvedValue(options.existingMessage ?? null),
        findMany: jest.fn().mockResolvedValue(options.unresolvedMessages ?? []),
      },
    };
    const caller = t.createCallerFactory(inboxRouter)({
      tenant: { id: 'tenant-1' },
      user: { id: 'seller-1', tenantId: 'tenant-1', role: 'USER' },
      prisma,
    } as any);
    return { caller, prisma };
  };

  it('routes a Meta conversation through Meta when both WhatsApp providers are connected', async () => {
    jest.spyOn(MessageSyncService.prototype, 'createOutgoingAttempt').mockResolvedValue({ message: { id: 'message-1', metadata: { deliveryStatus: 'SENDING' } } as any, created: true });
    const updateAttempt = jest.spyOn(MessageSyncService.prototype, 'updateOutgoingAttempt').mockResolvedValue({ id: 'message-1' } as any);
    const metaSend = jest.spyOn(WhatsAppConnector.prototype, 'sendMessage').mockResolvedValue({ success: true, messageId: 'meta-message-1' });
    const twilioSend = jest.spyOn(TwilioWhatsAppConnector.prototype, 'sendMessage').mockResolvedValue({ success: true, messageSid: 'twilio-message-1' });
    const { caller, prisma } = createCaller('META', { twilio: true, meta: true });

    await caller.sendMessage({ conversationId: 'conversation-1', content: 'Olá', idempotencyKey: 'meta-send-1' });

    expect(metaSend).toHaveBeenCalledWith({ tenantId: 'tenant-1', to: '+15551234567', text: 'Olá' });
    expect(twilioSend).not.toHaveBeenCalled();
    expect(prisma.twilioWhatsAppConnection.findFirst).not.toHaveBeenCalled();
    expect(updateAttempt).toHaveBeenCalledWith(expect.objectContaining({ provider: 'META_WHATSAPP', providerMessageId: 'meta-message-1', deliveryStatus: 'SENT' }));
  });

  it('routes a Twilio conversation only through Twilio', async () => {
    jest.spyOn(MessageSyncService.prototype, 'createOutgoingAttempt').mockResolvedValue({ message: { id: 'message-1', metadata: { deliveryStatus: 'SENDING' } } as any, created: true });
    const updateAttempt = jest.spyOn(MessageSyncService.prototype, 'updateOutgoingAttempt').mockResolvedValue({ id: 'message-1' } as any);
    const twilioSend = jest.spyOn(TwilioWhatsAppConnector.prototype, 'sendMessage').mockResolvedValue({ success: true, messageSid: 'twilio-message-1' });
    const metaSend = jest.spyOn(WhatsAppConnector.prototype, 'sendMessage').mockResolvedValue({ success: true, messageId: 'meta-message-1' });
    const { caller, prisma } = createCaller('TWILIO', { twilio: true, meta: true });

    await caller.sendMessage({ conversationId: 'conversation-1', content: 'Oi', idempotencyKey: 'twilio-send-1' });

    expect(twilioSend).toHaveBeenCalledWith({ tenantId: 'tenant-1', to: '+15551234567', text: 'Oi' });
    expect(metaSend).not.toHaveBeenCalled();
    expect(prisma.whatsAppConnection.findFirst).not.toHaveBeenCalled();
    expect(updateAttempt).toHaveBeenCalledWith(expect.objectContaining({ provider: 'TWILIO_WHATSAPP', providerMessageId: 'twilio-message-1', deliveryStatus: 'SENT' }));
  });

  it('rejects legacy conversations with multiple active providers and records a failed attempt', async () => {
    const recordOutgoing = jest.spyOn(MessageSyncService.prototype, 'recordOutgoing').mockResolvedValue({ message: { id: 'message-1' } } as any);
    const metaSend = jest.spyOn(WhatsAppConnector.prototype, 'sendMessage');
    const twilioSend = jest.spyOn(TwilioWhatsAppConnector.prototype, 'sendMessage');
    const { caller } = createCaller('', { twilio: true, meta: true });

    await expect(caller.sendMessage({ conversationId: 'conversation-1', content: 'Oi', idempotencyKey: 'ambiguous-1' })).rejects.toThrow('provider is ambiguous');
    expect(metaSend).not.toHaveBeenCalled();
    expect(twilioSend).not.toHaveBeenCalled();
    expect(recordOutgoing).toHaveBeenCalledWith(expect.objectContaining({
      metadata: expect.objectContaining({ channelProvider: '', deliveryStatus: 'FAILED' }),
    }));
  });

  it('records a provider rejection as failed and never records success', async () => {
    jest.spyOn(MessageSyncService.prototype, 'createOutgoingAttempt').mockResolvedValue({ message: { id: 'message-1', metadata: { deliveryStatus: 'SENDING' } } as any, created: true });
    const updateAttempt = jest.spyOn(MessageSyncService.prototype, 'updateOutgoingAttempt').mockResolvedValue({ id: 'message-1' } as any);
    jest.spyOn(WhatsAppConnector.prototype, 'sendMessage').mockResolvedValue({ success: false, error: 'Outside WhatsApp service window' });
    const { caller } = createCaller('META', { meta: true });

    await expect(caller.sendMessage({ conversationId: 'conversation-1', content: 'Olá', idempotencyKey: 'failed-1' })).resolves.toMatchObject({ ok: false, deliveryStatus: 'FAILED' });
    expect(updateAttempt).toHaveBeenCalledWith(expect.objectContaining({ provider: 'META_WHATSAPP', deliveryStatus: 'FAILED' }));
  });

  it('preserves an uncertain Meta send outcome for reconciliation instead of recording a definite failure', async () => {
    jest.spyOn(MessageSyncService.prototype, 'createOutgoingAttempt').mockResolvedValue({ message: { id: 'message-1', metadata: { deliveryStatus: 'SENDING' } } as any, created: true });
    const updateAttempt = jest.spyOn(MessageSyncService.prototype, 'updateOutgoingAttempt').mockResolvedValue({ id: 'message-1' } as any);
    jest.spyOn(WhatsAppConnector.prototype, 'sendMessage').mockResolvedValue({ success: false, deliveryStatus: 'UNKNOWN', error: 'temporary server error' });
    const { caller } = createCaller('META', { meta: true });

    await expect(caller.sendMessage({ conversationId: 'conversation-1', content: 'Olá', idempotencyKey: 'unknown-1' })).resolves.toMatchObject({ ok: false, deliveryStatus: 'UNKNOWN' });
    expect(updateAttempt).toHaveBeenCalledWith(expect.objectContaining({ provider: 'META_WHATSAPP', deliveryStatus: 'UNKNOWN', error: 'temporary server error' }));
  });

  it('does not call the provider again when the same idempotency key has an uncertain outcome', async () => {
    const message = { id: 'message-unknown', conversationId: 'conversation-1', content: 'Olá', metadata: { deliveryStatus: 'UNKNOWN' } };
    const { caller } = createCaller('META', { meta: true, existingMessage: message });
    const metaSend = jest.spyOn(WhatsAppConnector.prototype, 'sendMessage');

    await expect(caller.sendMessage({ conversationId: 'conversation-1', content: 'Olá', idempotencyKey: 'unknown-retry-1' }))
      .resolves.toMatchObject({ ok: false, deliveryStatus: 'UNKNOWN', message });
    expect(metaSend).not.toHaveBeenCalled();
  });

  it('blocks a new key for an identical message while a prior send is unresolved', async () => {
    const unresolved = { id: 'message-unknown', content: 'Olá', metadata: { channelProvider: 'META', deliveryStatus: 'UNKNOWN' } };
    const { caller } = createCaller('META', { meta: true, unresolvedMessages: [unresolved] });
    const metaSend = jest.spyOn(WhatsAppConnector.prototype, 'sendMessage');

    await expect(caller.sendMessage({ conversationId: 'conversation-1', content: 'Olá', idempotencyKey: 'new-key-while-unknown' }))
      .resolves.toMatchObject({ ok: false, deliveryStatus: 'UNKNOWN', message: unresolved });
    expect(metaSend).not.toHaveBeenCalled();
  });

  it('records Telegram provider confirmation and its external message id', async () => {
    const recordOutgoing = jest.spyOn(MessageSyncService.prototype, 'recordOutgoing').mockResolvedValue({ message: { id: 'message-1' } } as any);
    const telegramSend = jest.spyOn(TelegramConnector.prototype, 'sendMessage').mockResolvedValue({ success: true, messageId: 42 });
    const { caller } = createCaller('', { telegram: true }, 'telegram');

    await caller.sendMessage({ conversationId: 'conversation-1', content: 'Olá pelo Telegram', idempotencyKey: 'telegram-send-1' });

    expect(telegramSend).toHaveBeenCalledWith({ tenantId: 'tenant-1', chatId: '+15551234567', text: 'Olá pelo Telegram' });
    expect(recordOutgoing).toHaveBeenCalledWith(expect.objectContaining({ metadata: expect.objectContaining({ providerMessageId: '42', deliveryStatus: 'SENT' }) }));
  });

  it('records Instagram provider confirmation and its external message id', async () => {
    const recordOutgoing = jest.spyOn(MessageSyncService.prototype, 'recordOutgoing').mockResolvedValue({ message: { id: 'message-1' } } as any);
    const instagramSend = jest.spyOn(InstagramConnector.prototype, 'sendMessage').mockResolvedValue({ success: true, messageId: 'instagram-message-1' });
    const { caller } = createCaller('', {}, 'instagram');

    await caller.sendMessage({ conversationId: 'conversation-1', content: 'Olá pelo Instagram', idempotencyKey: 'instagram-send-1' });

    expect(instagramSend).toHaveBeenCalledWith({ tenantId: 'tenant-1', recipientId: '+15551234567', text: 'Olá pelo Instagram' });
    expect(recordOutgoing).toHaveBeenCalledWith(expect.objectContaining({ metadata: expect.objectContaining({ providerMessageId: 'instagram-message-1', deliveryStatus: 'SENT' }) }));
  });

  it('transfers a conversation to a same-tenant team and creates a team-visible handoff action', async () => {
    const prisma = {
      conversation: {
        findFirst: jest.fn().mockResolvedValue({ id: 'conversation-1', status: 'OPEN' }),
        update: jest.fn().mockResolvedValue({}),
      },
      userGroup: {
        findFirst: jest.fn().mockResolvedValue({ id: 'group-1', name: 'Sales' }),
      },
      nextAction: { upsert: jest.fn().mockResolvedValue({ id: 'action-1' }) },
    };
    const caller = t.createCallerFactory(inboxRouter)({
      tenant: { id: 'tenant-1' },
      user: { id: 'seller-1', tenantId: 'tenant-1', role: 'USER' },
      prisma,
    } as any);
    const emitSpy = jest.spyOn(eventBus, 'emit');

    await caller.assignAgent({ conversationId: 'conversation-1', groupId: 'group-1' });

    expect(prisma.userGroup.findFirst).toHaveBeenCalledWith({ where: { id: 'group-1', tenantId: 'tenant-1' }, select: { id: true, name: true } });
    expect(prisma.conversation.update).toHaveBeenCalledWith({
      where: { id: 'conversation-1' },
      data: { agentId: undefined, assigneeId: null, assignedGroupId: 'group-1', controlMode: 'HUMAN', status: 'PENDING' },
    });
    expect(prisma.nextAction.upsert).toHaveBeenCalledWith(expect.objectContaining({
      where: { tenantId_sourceKey: { tenantId: 'tenant-1', sourceKey: 'conversation-handoff:conversation-1' } },
      create: expect.objectContaining({ assignedGroupId: 'group-1', assigneeId: null }),
    }));
    expect(emitSpy).toHaveBeenCalledWith('conversation.status', expect.objectContaining({
      tenantId: 'tenant-1',
      conversationId: 'conversation-1',
      status: 'PENDING',
      metadata: expect.objectContaining({ assignedGroupId: 'group-1', assignedGroupName: 'Sales' }),
    }));
  });

  it('rejects a group from another tenant without changing the conversation', async () => {
    const prisma = {
      conversation: { findFirst: jest.fn().mockResolvedValue({ id: 'conversation-1', status: 'OPEN' }), update: jest.fn() },
      userGroup: { findFirst: jest.fn().mockResolvedValue(null) },
    };
    const caller = t.createCallerFactory(inboxRouter)({
      tenant: { id: 'tenant-1' },
      user: { id: 'seller-1', tenantId: 'tenant-1', role: 'USER' },
      prisma,
    } as any);

    await expect(caller.assignAgent({ conversationId: 'conversation-1', groupId: 'foreign-group' })).rejects.toThrow('Assignment group not found in tenant');
    expect(prisma.conversation.update).not.toHaveBeenCalled();
  });
});

describe('InboxRouter provider activation', () => {
  const createActivationCaller = (role: string, prisma: Record<string, any>) => t.createCallerFactory(inboxRouter)({
    tenant: { id: 'tenant-1' },
    user: { id: 'admin-1', tenantId: 'tenant-1', role },
    prisma,
  } as any);

  it('blocks a tenant activation when provider acceptance is absent', async () => {
    const prisma = {
      providerEnvironmentReadiness: { findUnique: jest.fn().mockResolvedValue({ accepted: false, blockedReason: 'No real acceptance' }) },
    };
    const caller = createActivationCaller('ADMIN', prisma);

    await expect(caller.updateProviderActivation({ provider: 'GMAIL', syncEnabled: false, sendEnabled: true, sequencesEnabled: false }))
      .rejects.toThrow('record verified configuration, connection, scopes, and acceptance evidence first');
  });

  it('lets a tenant admin enable selected capabilities for an accepted provider and audits the change', async () => {
    const activation = { id: 'activation-1', provider: 'GMAIL', syncEnabled: false, sendEnabled: true, sequencesEnabled: false, acceptanceVersion: 'gmail-v1' };
    const tx = {
      tenantProviderActivation: {
        findUnique: jest.fn().mockResolvedValue(null),
        upsert: jest.fn().mockResolvedValue(activation),
      },
      providerActivationAudit: { create: jest.fn().mockResolvedValue({ id: 'audit-1' }) },
    };
    const prisma = {
      providerEnvironmentReadiness: { findUnique: jest.fn().mockResolvedValue({
        accepted: true,
        acceptanceVersion: 'gmail-v1',
        evidenceReference: 'docs/gmail-staging-acceptance.md',
        authorizedScopes: ['https://www.googleapis.com/auth/gmail.send'],
        configurationVerifiedAt: new Date(),
        connectionVerifiedAt: new Date(),
      }) },
      emailMailbox: { findFirst: jest.fn().mockResolvedValue({ id: 'mailbox-1', scopes: ['https://www.googleapis.com/auth/gmail.send'] }) },
      $transaction: jest.fn(async (callback: (transaction: typeof tx) => unknown) => callback(tx)),
    };
    const caller = createActivationCaller('ADMIN', prisma);

    await expect(caller.updateProviderActivation({ provider: 'GMAIL', syncEnabled: false, sendEnabled: true, sequencesEnabled: false }))
      .resolves.toEqual(activation);

    expect(tx.tenantProviderActivation.upsert).toHaveBeenCalledWith(expect.objectContaining({
      create: expect.objectContaining({ tenantId: 'tenant-1', provider: 'GMAIL', syncEnabled: false, sendEnabled: true, sequencesEnabled: false, acceptanceVersion: 'gmail-v1' }),
    }));
    expect(tx.providerActivationAudit.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ tenantId: 'tenant-1', actorUserId: 'admin-1', provider: 'GMAIL', afterState: expect.objectContaining({ sendEnabled: true }) }),
    }));
  });

  it('does not let a tenant manager change provider activation', async () => {
    const caller = createActivationCaller('MANAGER', {});
    await expect(caller.updateProviderActivation({ provider: 'GMAIL', syncEnabled: false, sendEnabled: false, sequencesEnabled: false }))
      .rejects.toThrow('Only tenant administrators can change provider activation');
  });
});

describe('InboxRouter inbound CRM association', () => {
  const makeCaller = (prisma: Record<string, any>) => t.createCallerFactory(inboxRouter)({
    tenant: { id: 'tenant-1' },
    user: { id: 'seller-1', tenantId: 'tenant-1', role: 'USER' },
    prisma,
  } as any);

  it('returns only tenant-scoped candidates for an ambiguous conversation', async () => {
    const prisma = {
      conversation: { findFirst: jest.fn().mockResolvedValue({ contactId: null, leadId: null, metadata: { crmAssociationStatus: 'AMBIGUOUS', candidateContactIds: ['contact-1', 'foreign-contact'], candidateLeadIds: ['lead-1'] } }) },
      contact: { findMany: jest.fn().mockResolvedValue([{ id: 'contact-1', name: 'Ana' }]) },
      lead: { findMany: jest.fn().mockResolvedValue([{ id: 'lead-1', name: 'Negócio', contactId: 'contact-1' }]) },
    };
    const caller = makeCaller(prisma);

    const result = await caller.getInboundAssociation({ conversationId: 'conversation-1' });

    expect(prisma.conversation.findFirst).toHaveBeenCalledWith(expect.objectContaining({ where: { id: 'conversation-1', tenantId: 'tenant-1' } }));
    expect(prisma.contact.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { id: { in: ['contact-1', 'foreign-contact'] }, tenantId: 'tenant-1' } }));
    expect(result.candidateContacts).toEqual([{ id: 'contact-1', name: 'Ana' }]);
    expect(result.candidateLeads).toEqual([{ id: 'lead-1', name: 'Negócio', contactId: 'contact-1' }]);
  });

  it('rejects choosing a contact from another tenant without updating the conversation', async () => {
    const prisma = {
      conversation: { findFirst: jest.fn().mockResolvedValue({ metadata: {} }), update: jest.fn() },
      contact: { findFirst: jest.fn().mockResolvedValue(null) },
    };
    const caller = makeCaller(prisma);

    await expect(caller.associateInboundLead({ conversationId: 'conversation-1', contactId: 'foreign-contact' })).rejects.toThrow('Contact not found in tenant');
    expect(prisma.contact.findFirst).toHaveBeenCalledWith({ where: { id: 'foreign-contact', tenantId: 'tenant-1' }, select: { id: true } });
    expect(prisma.conversation.update).not.toHaveBeenCalled();
  });

  it('keeps lead candidates available when the seller chooses a contact with multiple leads', async () => {
    const prisma = {
      conversation: { findFirst: jest.fn().mockResolvedValue({ metadata: { crmAssociationStatus: 'AMBIGUOUS' } }), update: jest.fn() },
      contact: { findFirst: jest.fn().mockResolvedValue({ id: 'contact-1' }) },
      lead: { findMany: jest.fn().mockResolvedValue([{ id: 'lead-1' }, { id: 'lead-2' }]) },
    };
    const caller = makeCaller(prisma);

    await caller.associateInboundLead({ conversationId: 'conversation-1', contactId: 'contact-1' });

    expect(prisma.conversation.update).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({
      contactId: 'contact-1', leadId: null,
      metadata: expect.objectContaining({ crmAssociationStatus: 'CONTACT_MATCHED_LEAD_AMBIGUOUS', candidateLeadIds: ['lead-1', 'lead-2'] }),
    }) }));
  });

  it('links a selected lead and its contact, then clears unresolved candidates', async () => {
    const prisma = {
      conversation: { findFirst: jest.fn().mockResolvedValue({ metadata: { candidateContactIds: ['contact-x'], candidateLeadIds: ['lead-1'] } }), update: jest.fn() },
      lead: { findFirst: jest.fn().mockResolvedValue({ id: 'lead-1', contactId: 'contact-1' }) },
    };
    const caller = makeCaller(prisma);

    await caller.associateInboundLead({ conversationId: 'conversation-1', leadId: 'lead-1' });

    expect(prisma.conversation.update).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({
      contactId: 'contact-1', leadId: 'lead-1',
      metadata: expect.objectContaining({ crmAssociationStatus: 'MATCHED_MANUAL', candidateContactIds: [], candidateLeadIds: [] }),
    }) }));
  });

  it('creates a qualified inbound lead, links the conversation, and queues follow-up', async () => {
    const prisma = {
      conversation: { findFirst: jest.fn().mockResolvedValue({ id: 'conversation-1', customerNumber: '+1 (555) 123-4567', contactId: null, metadata: { channel: 'WHATSAPP' } }), update: jest.fn() },
      contact: { findMany: jest.fn().mockResolvedValue([]), create: jest.fn().mockResolvedValue({ id: 'contact-1' }) },
      lead: { create: jest.fn().mockResolvedValue({ id: 'lead-1', name: 'Ana Silva' }) },
      nextAction: { upsert: jest.fn().mockResolvedValue({ id: 'action-1' }) },
    };
    const caller = makeCaller(prisma);

    const result = await caller.createInboundLead({ conversationId: 'conversation-1', name: 'Ana Silva' });

    expect(prisma.contact.create).toHaveBeenCalledWith({ data: { tenantId: 'tenant-1', name: 'Ana Silva', email: undefined, phone: '15551234567' }, select: { id: true } });
    expect(prisma.lead.create).toHaveBeenCalledWith({ data: expect.objectContaining({ tenantId: 'tenant-1', ownerId: 'seller-1', contactId: 'contact-1', status: 'NEW' }), select: { id: true, name: true } });
    expect(prisma.conversation.update).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ contactId: 'contact-1', leadId: 'lead-1' }) }));
    expect(prisma.nextAction.upsert).toHaveBeenCalledWith(expect.objectContaining({ create: expect.objectContaining({ leadId: 'lead-1', conversationId: 'conversation-1' }) }));
    expect(result.lead).toEqual({ id: 'lead-1', name: 'Ana Silva' });
  });

  it('rejects duplicate phone matches when creating a lead instead of choosing silently', async () => {
    const prisma = {
      conversation: { findFirst: jest.fn().mockResolvedValue({ id: 'conversation-1', customerNumber: '15551234567', contactId: null, metadata: {} }) },
      contact: { findMany: jest.fn().mockResolvedValue([{ id: 'contact-1', phone: '+1 555 123 4567' }, { id: 'contact-2', phone: '15551234567' }]), create: jest.fn() },
      lead: { create: jest.fn() },
    };
    const caller = makeCaller(prisma);

    await expect(caller.createInboundLead({ conversationId: 'conversation-1', name: 'Ana Silva' })).rejects.toThrow('Multiple contacts match this phone number');
    expect(prisma.contact.create).not.toHaveBeenCalled();
    expect(prisma.lead.create).not.toHaveBeenCalled();
  });
});
