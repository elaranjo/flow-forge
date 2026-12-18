import { EmailMailboxService } from './email-mailbox.service';

describe('EmailMailboxService', () => {
  const originalEnv = { ...process.env };
  const providerActivationModels = (provider: 'GMAIL' | 'MICROSOFT_365') => ({
    providerEnvironmentReadiness: { findUnique: jest.fn().mockResolvedValue({ accepted: true, acceptanceVersion: 'acceptance-v1' }) },
    tenantProviderActivation: { findUnique: jest.fn().mockResolvedValue({ syncEnabled: true, sendEnabled: true, sequencesEnabled: true, acceptanceVersion: 'acceptance-v1', provider }) },
  });
  afterEach(() => {
    process.env = { ...originalEnv };
    jest.restoreAllMocks();
  });

  it('creates a signed seller-scoped Google OAuth state with read and send scopes', async () => {
    process.env.GOOGLE_CLIENT_ID = 'client-id';
    process.env.GOOGLE_CLIENT_SECRET = 'client-secret';
    process.env.JWT_SECRET = 'a'.repeat(40);
    process.env.APP_URL = 'https://api.example.test';
    const service = new EmailMailboxService({} as any);

    const authorizationUrl = await service.createAuthorizationUrl({ tenantId: 'tenant-1', userId: 'seller-1', provider: 'GOOGLE' });
    const url = new URL(authorizationUrl);
    const state = url.searchParams.get('state')!;

    expect(url.hostname).toBe('accounts.google.com');
    expect(url.searchParams.get('scope')).toContain('gmail.send');
    expect(url.searchParams.get('scope')).toContain('gmail.readonly');
    expect((service as any).verifyState(state, 'GOOGLE')).toEqual({ tenantId: 'tenant-1', userId: 'seller-1' });
  });

  it('rejects a tampered or cross-provider OAuth state', async () => {
    process.env.GOOGLE_CLIENT_ID = 'client-id';
    process.env.GOOGLE_CLIENT_SECRET = 'client-secret';
    process.env.JWT_SECRET = 'a'.repeat(40);
    const service = new EmailMailboxService({} as any);
    const url = new URL(await service.createAuthorizationUrl({ tenantId: 'tenant-1', userId: 'seller-1', provider: 'GOOGLE' }));
    const [payload, signature] = url.searchParams.get('state')!.split('.');

    expect(() => (service as any).verifyState(`${payload}.${signature}x`, 'GOOGLE')).toThrow('signature');
    expect(() => (service as any).verifyState(`${payload}.${signature}`, 'MICROSOFT')).toThrow('mismatched');
  });

  it('prevents the same provider account from being connected to two users in one tenant', async () => {
    process.env.GOOGLE_CLIENT_ID = 'client-id';
    process.env.GOOGLE_CLIENT_SECRET = 'client-secret';
    process.env.JWT_SECRET = 'a'.repeat(40);
    const existing = { id: 'mailbox-1', userId: 'seller-2' };
    const prisma: Record<string, any> = {
      emailMailbox: {
        findFirst: jest.fn().mockResolvedValue(existing),
        update: jest.fn(),
        create: jest.fn(),
      },
    };
    jest.spyOn(global, 'fetch')
      .mockResolvedValueOnce({ ok: true, json: async () => ({ access_token: 'access', refresh_token: 'refresh', expires_in: 3600 }) } as Response)
      .mockResolvedValueOnce({ ok: true, json: async () => ({ emailAddress: 'seller@example.test' }) } as Response);
    const service = new EmailMailboxService(prisma as any);
    const authorizationUrl = new URL(await service.createAuthorizationUrl({ tenantId: 'tenant-1', userId: 'seller-1', provider: 'GOOGLE' }));

    await expect(service.completeAuthorization({ provider: 'GOOGLE', code: 'code', state: authorizationUrl.searchParams.get('state')! }))
      .rejects.toThrow('already connected by another user');
    expect(prisma.emailMailbox.findFirst).toHaveBeenCalledWith({ where: { tenantId: 'tenant-1', provider: 'GOOGLE', email: 'seller@example.test' } });
    expect(prisma.emailMailbox.update).not.toHaveBeenCalled();
    expect(prisma.emailMailbox.create).not.toHaveBeenCalled();
  });

  it('lists only the requesting seller tenant mailbox fields without secrets', async () => {
    const mailbox = { id: 'mailbox-1', provider: 'GOOGLE', email: 'seller@example.test', syncStatus: 'ACTIVE' };
    const emailMailbox = { findMany: jest.fn().mockResolvedValue([mailbox]) };
    const service = new EmailMailboxService({ emailMailbox } as any);

    await expect(service.listForUser({ tenantId: 'tenant-1', userId: 'seller-1' })).resolves.toEqual([mailbox]);
    expect(emailMailbox.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { tenantId: 'tenant-1', userId: 'seller-1' },
      select: expect.not.objectContaining({ accessToken: true, refreshToken: true }),
    }));
  });

  it('upserts provider threads and messages by stable external identifiers on replay', async () => {
    const emailThread = { upsert: jest.fn().mockResolvedValue({ id: 'thread-1', contactId: null, leadId: null, dealId: null }) };
    const emailMessage = { upsert: jest.fn().mockResolvedValue({ id: 'message-1' }) };
    const prisma: Record<string, any> = {
      contact: { findMany: jest.fn().mockResolvedValue([]) },
      lead: { findMany: jest.fn().mockResolvedValue([]) },
      deal: { findMany: jest.fn().mockResolvedValue([]) },
      emailThread,
      emailMessage,
    };
    const service = new EmailMailboxService(prisma as any);
    const params = {
      mailbox: { id: 'mailbox-1', tenantId: 'tenant-1', userId: 'seller-1', email: 'seller@example.test' },
      providerMessageId: 'provider-message-1',
      externalThreadId: 'provider-thread-1',
      fromEmail: 'seller@example.test',
      toEmails: ['customer@example.test'],
      subject: 'Follow-up',
      textBody: 'Checking in',
      sentAt: new Date('2026-10-07T12:00:00.000Z'),
      direction: 'OUTBOUND' as const,
    };

    await (service as any).persistSyncedMessage(params);
    await (service as any).persistSyncedMessage(params);

    expect(emailThread.upsert).toHaveBeenCalledTimes(2);
    expect(emailThread.upsert).toHaveBeenNthCalledWith(1, expect.objectContaining({
      where: { mailboxId_externalThreadId: { mailboxId: 'mailbox-1', externalThreadId: 'provider-thread-1' } },
    }));
    expect(emailMessage.upsert).toHaveBeenCalledTimes(2);
    expect(emailMessage.upsert).toHaveBeenNthCalledWith(2, expect.objectContaining({
      where: { mailboxId_providerMessageId: { mailboxId: 'mailbox-1', providerMessageId: 'provider-message-1' } },
    }));
  });

  it('keeps ambiguous CRM matches reviewable without choosing a contact silently', async () => {
    const emailThread = { upsert: jest.fn().mockResolvedValue({ id: 'thread-1', contactId: null, leadId: null, dealId: null }) };
    const prisma: Record<string, any> = {
      contact: { findMany: jest.fn().mockResolvedValue([{ id: 'contact-1' }, { id: 'contact-2' }]) },
      lead: { findMany: jest.fn().mockResolvedValue([]) },
      deal: { findMany: jest.fn() },
      emailThread,
      emailMessage: { findFirst: jest.fn().mockResolvedValue(null), upsert: jest.fn().mockResolvedValue({ id: 'message-1' }) },
      nextAction: { upsert: jest.fn().mockResolvedValue({ id: 'action-1' }) },
      salesSequenceExecution: { findMany: jest.fn().mockResolvedValue([]), updateMany: jest.fn().mockResolvedValue({ count: 0 }) },
    };
    prisma.temporalCommand = { upsert: jest.fn().mockResolvedValue({}) };
    prisma.$transaction = jest.fn(async (callback: (transaction: Record<string, any>) => unknown) => callback(prisma));
    const service = new EmailMailboxService(prisma as any);

    await (service as any).persistSyncedMessage({
      mailbox: { id: 'mailbox-1', tenantId: 'tenant-1', userId: 'seller-1', email: 'seller@example.test' },
      providerMessageId: 'provider-message-1',
      externalThreadId: 'provider-thread-1',
      fromEmail: 'customer@example.test',
      toEmails: ['seller@example.test'],
      subject: 'Question',
      textBody: 'Hello',
      sentAt: new Date('2026-10-07T12:00:00.000Z'),
      direction: 'INBOUND',
    });

    expect(emailThread.upsert).toHaveBeenCalledWith(expect.objectContaining({
      create: expect.objectContaining({
        associationStatus: 'NEEDS_REVIEW',
        participants: expect.objectContaining({ candidateContactIds: ['contact-1', 'contact-2'] }),
      }),
    }));
  });

  it('preserves a seller-reviewed thread association when later messages arrive', async () => {
    const emailThread = {
      findFirst: jest.fn().mockResolvedValue({ id: 'thread-1', associationStatus: 'LINKED', contactId: 'contact-manual', leadId: 'lead-manual', dealId: 'deal-manual' }),
      upsert: jest.fn().mockResolvedValue({ id: 'thread-1', contactId: 'contact-manual', leadId: 'lead-manual', dealId: 'deal-manual' }),
    };
    const prisma = {
      contact: { findMany: jest.fn().mockResolvedValue([{ id: 'contact-auto' }]) },
      lead: { findMany: jest.fn().mockResolvedValue([{ id: 'lead-auto', contactId: 'contact-auto' }]) },
      deal: { findMany: jest.fn().mockResolvedValue([{ id: 'deal-auto' }]) },
      emailThread,
      emailMessage: { findFirst: jest.fn().mockResolvedValue(null), upsert: jest.fn().mockResolvedValue({ id: 'message-1' }) },
    };
    const service = new EmailMailboxService(prisma as any);

    await (service as any).persistSyncedMessage({
      mailbox: { id: 'mailbox-1', tenantId: 'tenant-1', userId: 'seller-1', email: 'seller@example.test' },
      providerMessageId: 'message-next', externalThreadId: 'provider-thread-1', fromEmail: 'seller@example.test', toEmails: ['customer@example.test'],
      subject: 'Another reply', textBody: 'Following up', sentAt: new Date(), direction: 'OUTBOUND',
    });

    expect(emailThread.upsert).toHaveBeenCalledWith(expect.objectContaining({ create: expect.objectContaining({
      contactId: 'contact-manual', leadId: 'lead-manual', dealId: 'deal-manual', associationStatus: 'LINKED',
    }) }));
  });

  it('shows CRM email history only from the requesting seller mailbox in the same tenant', async () => {
    const lead = { findFirst: jest.fn().mockResolvedValue({ id: 'lead-1' }) };
    const emailThread = { findMany: jest.fn().mockResolvedValue([{ id: 'thread-1' }]) };
    const service = new EmailMailboxService({ lead, emailThread } as any);

    await expect(service.listThreadsForLead({ tenantId: 'tenant-1', userId: 'seller-1', leadId: 'lead-1' })).resolves.toEqual([{ id: 'thread-1' }]);

    expect(emailThread.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { tenantId: 'tenant-1', leadId: 'lead-1', mailbox: { tenantId: 'tenant-1', userId: 'seller-1' } },
    }));
  });

  it('validates a manual thread association within the seller mailbox and tenant', async () => {
    const prisma = {
      emailMailbox: { findFirst: jest.fn().mockResolvedValue({ id: 'mailbox-1' }) },
      emailThread: { findFirst: jest.fn().mockResolvedValue({ id: 'thread-1' }), update: jest.fn().mockResolvedValue({}) },
      contact: { findFirst: jest.fn().mockResolvedValue({ id: 'contact-1' }) },
    };
    const service = new EmailMailboxService(prisma as any);

    await service.associateThread({ tenantId: 'tenant-1', userId: 'seller-1', mailboxId: 'mailbox-1', threadId: 'thread-1', contactId: 'contact-1' });

    expect(prisma.emailThread.update).toHaveBeenCalledWith({ where: { id: 'thread-1' }, data: { contactId: 'contact-1', leadId: null, dealId: null, associationStatus: 'LINKED' } });
    expect(prisma.contact.findFirst).toHaveBeenCalledWith({ where: { id: 'contact-1', tenantId: 'tenant-1' }, select: { id: true } });
  });

  it('does not send a repeated idempotency key when a confirmed provider message exists', async () => {
    const emailMessage = { findFirst: jest.fn().mockResolvedValue({ id: 'message-1', threadId: 'thread-1', deliveryStatus: 'SENT' }) };
    const prisma = {
      ...providerActivationModels('GMAIL'),
      tenant: { findUnique: jest.fn().mockResolvedValue({ salesWorkflowSettings: { emailSendingEnabled: true } }) },
      emailMailbox: { findFirst: jest.fn().mockResolvedValue({ id: 'mailbox-1', email: 'seller@example.test', provider: 'GOOGLE', expiresAt: new Date(Date.now() + 600_000), accessToken: 'token' }) },
      emailMessage,
    };
    const fetchSpy = jest.spyOn(global, 'fetch');
    const service = new EmailMailboxService(prisma as any);

    await expect(service.send({ tenantId: 'tenant-1', userId: 'seller-1', mailboxId: 'mailbox-1', to: 'customer@example.test', subject: 'Hi', textBody: 'Hello', idempotencyKey: 'sequence:run:step' })).resolves.toEqual({ threadId: 'thread-1', messageId: 'message-1' });
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('blocks sends to a recipient suppressed for the same tenant', async () => {
    const emailRecipientSuppression = { findUnique: jest.fn().mockResolvedValue({ id: 'suppression-1' }) };
    const prisma = {
      ...providerActivationModels('GMAIL'),
      tenant: { findUnique: jest.fn().mockResolvedValue({ salesWorkflowSettings: { emailSendingEnabled: true } }) },
      emailMailbox: { findFirst: jest.fn().mockResolvedValue({ id: 'mailbox-1', email: 'seller@example.test', provider: 'GOOGLE', expiresAt: new Date(Date.now() + 600_000), accessToken: 'token' }) },
      emailMessage: { findFirst: jest.fn().mockResolvedValue(null) },
      emailRecipientSuppression,
    };
    const service = new EmailMailboxService(prisma as any);

    await expect(service.send({ tenantId: 'tenant-1', userId: 'seller-1', mailboxId: 'mailbox-1', to: 'Customer <CUSTOMER@example.test>', subject: 'Hi', textBody: 'Hello', idempotencyKey: 'sequence:run:step' })).rejects.toThrow('opted out');

    expect(emailRecipientSuppression.findUnique).toHaveBeenCalledWith({
      where: { tenantId_normalizedEmail: { tenantId: 'tenant-1', normalizedEmail: 'customer@example.test' } },
      select: { id: true },
    });
  });

  it('blocks external email sending when provider acceptance or the tenant send flag is missing', async () => {
    const prisma = {
      providerEnvironmentReadiness: { findUnique: jest.fn().mockResolvedValue({ accepted: true, acceptanceVersion: 'gmail-v1' }) },
      tenantProviderActivation: { findUnique: jest.fn().mockResolvedValue({ sendEnabled: false, acceptanceVersion: 'gmail-v1' }) },
      tenant: { findUnique: jest.fn().mockResolvedValue({ salesWorkflowSettings: { emailSendingEnabled: true } }) },
      emailMailbox: { findFirst: jest.fn().mockResolvedValue({ id: 'mailbox-1', provider: 'GOOGLE', email: 'seller@example.test', accessToken: 'token', expiresAt: new Date(Date.now() + 600_000), syncStatus: 'ACTIVE' }) },
    };
    const fetchSpy = jest.spyOn(global, 'fetch');
    const service = new EmailMailboxService(prisma as any);

    await expect(service.send({ tenantId: 'tenant-1', userId: 'seller-1', mailboxId: 'mailbox-1', to: 'customer@example.test', subject: 'Hi', textBody: 'Hello' }))
      .rejects.toThrow('not accepted and enabled');
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('persists an inbound opt-out before cancelling related sequences', async () => {
    const suppressionUpsert = jest.fn().mockResolvedValue({});
    const prisma = {
      contact: { findMany: jest.fn().mockResolvedValue([]) },
      lead: { findMany: jest.fn().mockResolvedValue([]) },
      deal: { findMany: jest.fn().mockResolvedValue([]) },
      emailThread: { findFirst: jest.fn().mockResolvedValue(null), upsert: jest.fn().mockResolvedValue({ id: 'thread-1' }) },
      emailMessage: { findFirst: jest.fn().mockResolvedValue(null), upsert: jest.fn().mockResolvedValue({ id: 'message-1' }) },
      emailRecipientSuppression: { upsert: suppressionUpsert },
    };
    const service = new EmailMailboxService(prisma as any);
    jest.spyOn(service as any, 'cancelRelatedSequences').mockResolvedValue(undefined);

    await (service as any).persistSyncedMessage({
      mailbox: { id: 'mailbox-1', tenantId: 'tenant-1', userId: 'seller-1', email: 'seller@example.test' },
      providerMessageId: 'provider-reply-1', externalThreadId: 'thread-external-1', fromEmail: 'Customer <CUSTOMER@example.test>',
      toEmails: ['seller@example.test'], subject: 'Stop', textBody: 'Please unsubscribe me', sentAt: new Date(), direction: 'INBOUND',
    });

    expect(suppressionUpsert).toHaveBeenCalledWith(expect.objectContaining({
      where: { tenantId_normalizedEmail: { tenantId: 'tenant-1', normalizedEmail: 'customer@example.test' } },
      create: expect.objectContaining({ sourceMessageId: 'provider-reply-1', reason: 'OPT_OUT' }),
    }));
  });

  it('keeps email sync and sending independently disabled by tenant rollout settings', async () => {
    const tenant = { findUnique: jest.fn().mockResolvedValue({ salesWorkflowSettings: { emailSyncEnabled: false, emailSendingEnabled: false } }) };
    const emailMailbox = { findFirst: jest.fn() };
    const fetchSpy = jest.spyOn(global, 'fetch');
    const service = new EmailMailboxService({ tenant, emailMailbox } as any);

    await expect(service.syncMailbox({ tenantId: 'tenant-1', userId: 'seller-1', mailboxId: 'mailbox-1' })).rejects.toThrow('synchronization is disabled');
    await expect(service.send({ tenantId: 'tenant-1', userId: 'seller-1', mailboxId: 'mailbox-1', to: 'customer@example.test', subject: 'Hi', textBody: 'Hello' })).rejects.toThrow('sending is disabled');
    expect(emailMailbox.findFirst).not.toHaveBeenCalled();
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('refreshes an expired Gmail token and stores rotated credentials', async () => {
    process.env.GOOGLE_CLIENT_ID = 'client-id';
    process.env.GOOGLE_CLIENT_SECRET = 'client-secret';
    const emailMailbox = { update: jest.fn().mockResolvedValue({}) };
    jest.spyOn(global, 'fetch').mockResolvedValue({ ok: true, json: async () => ({ access_token: 'fresh-token', refresh_token: 'rotated-refresh', expires_in: 3600 }) } as Response);
    const service = new EmailMailboxService({ emailMailbox } as any);

    await expect((service as any).getAccessToken({ id: 'mailbox-1', provider: 'GOOGLE', accessToken: 'old-token', refreshToken: 'refresh-token', expiresAt: new Date(Date.now() - 1000) })).resolves.toBe('fresh-token');
    expect(emailMailbox.update).toHaveBeenCalledWith(expect.objectContaining({ where: { id: 'mailbox-1' }, data: expect.objectContaining({ accessToken: 'fresh-token', refreshToken: 'rotated-refresh', syncStatus: 'ACTIVE' }) }));
  });

  it('marks a revoked refresh token as requiring seller reconnection', async () => {
    process.env.GOOGLE_CLIENT_ID = 'client-id';
    process.env.GOOGLE_CLIENT_SECRET = 'client-secret';
    const emailMailbox = { update: jest.fn().mockResolvedValue({}) };
    jest.spyOn(global, 'fetch').mockResolvedValue({ ok: false, json: async () => ({ error_description: 'invalid_grant' }) } as Response);
    const service = new EmailMailboxService({ emailMailbox } as any);

    await expect((service as any).getAccessToken({ id: 'mailbox-1', provider: 'GOOGLE', accessToken: 'old-token', refreshToken: 'revoked', expiresAt: new Date(Date.now() - 1000) })).rejects.toThrow('Mailbox requires reconnection');
    expect(emailMailbox.update).toHaveBeenCalledWith({ where: { id: 'mailbox-1' }, data: { syncStatus: 'NEEDS_REAUTH', lastSyncError: 'OAuth token refresh failed' } });
  });

  it('incrementally syncs Gmail history once per provider message and advances the history cursor', async () => {
    const emailMailbox = { update: jest.fn().mockResolvedValue({}) };
    const prisma = { emailMailbox };
    const service = new EmailMailboxService(prisma as any);
    const persist = jest.spyOn(service as any, 'persistSyncedMessage').mockResolvedValue(undefined);
    jest.spyOn(global, 'fetch')
      .mockResolvedValueOnce({ ok: true, status: 200, json: async () => ({ historyId: 'history-11', history: [{ messagesAdded: [{ message: { id: 'm1' } }, { message: { id: 'm1' } }, { message: { id: 'm2' } }] }] }) } as Response)
      .mockResolvedValueOnce({ ok: true, json: async () => ({ id: 'm1', threadId: 't1', internalDate: '1791374400000', payload: { headers: [{ name: 'From', value: 'Customer <customer@example.test>' }, { name: 'To', value: 'seller@example.test' }, { name: 'Subject', value: 'Question' }], mimeType: 'text/plain', body: { data: Buffer.from('Hello').toString('base64url') } } }) } as Response)
      .mockResolvedValueOnce({ ok: true, json: async () => ({ id: 'm2', threadId: 't2', internalDate: '1791374400000', payload: { headers: [{ name: 'From', value: 'seller@example.test' }, { name: 'To', value: 'customer@example.test' }, { name: 'Subject', value: 'Reply' }], mimeType: 'text/plain', body: { data: Buffer.from('Hi').toString('base64url') } } }) } as Response);

    await expect((service as any).syncGmail({ id: 'mailbox-1', email: 'seller@example.test', tenantId: 'tenant-1', userId: 'seller-1', syncCursor: 'history-10' }, 'token')).resolves.toBe(2);

    expect(persist).toHaveBeenCalledTimes(2);
    expect(persist).toHaveBeenCalledWith(expect.objectContaining({ providerMessageId: 'm1', direction: 'INBOUND', textBody: 'Hello' }));
    expect(emailMailbox.update).toHaveBeenCalledWith({ where: { id: 'mailbox-1' }, data: { syncCursor: 'history-11' } });
  });

  it('saves separate Microsoft Graph delta cursors for inbox and sent mail', async () => {
    const emailMailbox = { update: jest.fn().mockResolvedValue({}) };
    const service = new EmailMailboxService({ emailMailbox } as any);
    const persist = jest.spyOn(service as any, 'persistSyncedMessage').mockResolvedValue(undefined);
    jest.spyOn(global, 'fetch')
      .mockResolvedValueOnce({ ok: true, json: async () => ({ value: [{ id: 'in-1', conversationId: 'thread-1', from: { emailAddress: { address: 'customer@example.test' } }, toRecipients: [{ emailAddress: { address: 'seller@example.test' } }], subject: 'Question', body: { contentType: 'html', content: '<p>Hello&nbsp;there</p>' }, receivedDateTime: '2026-10-07T10:00:00Z' }], '@odata.deltaLink': 'inbox-next' }) } as Response)
      .mockResolvedValueOnce({ ok: true, json: async () => ({ value: [{ id: 'sent-1', conversationId: 'thread-1', from: { emailAddress: { address: 'seller@example.test' } }, toRecipients: [{ emailAddress: { address: 'customer@example.test' } }], subject: 'Reply', body: { contentType: 'text', content: 'Hi' }, sentDateTime: '2026-10-07T10:05:00Z' }], '@odata.deltaLink': 'sent-next' }) } as Response);

    await expect((service as any).syncMicrosoft({ id: 'mailbox-1', email: 'seller@example.test', tenantId: 'tenant-1', userId: 'seller-1', syncCursor: JSON.stringify({ inbox: 'inbox-old', sentitems: 'sent-old' }) }, 'token')).resolves.toBe(2);

    expect(persist).toHaveBeenNthCalledWith(1, expect.objectContaining({ providerMessageId: 'in-1', direction: 'INBOUND', textBody: 'Hello there' }));
    expect(persist).toHaveBeenNthCalledWith(2, expect.objectContaining({ providerMessageId: 'sent-1', direction: 'OUTBOUND' }));
    expect(emailMailbox.update).toHaveBeenCalledWith({ where: { id: 'mailbox-1' }, data: { syncCursor: JSON.stringify({ inbox: 'inbox-next', sentitems: 'sent-next' }) } });
  });

  it('disconnects the seller mailbox, revokes Google access, and clears stored tokens', async () => {
    const emailMailbox = {
      findFirst: jest.fn().mockResolvedValue({ id: 'mailbox-1', provider: 'GOOGLE', accessToken: 'access-token' }),
      update: jest.fn().mockResolvedValue({}),
    };
    const salesSequenceExecution = { findMany: jest.fn().mockResolvedValue([]) };
    const prisma: Record<string, any> = {
      emailMailbox,
      salesSequenceExecution,
      temporalCommand: { upsert: jest.fn().mockResolvedValue({}) },
    };
    prisma.$transaction = jest.fn(async (callback: (transaction: Record<string, any>) => unknown) => callback(prisma));
    const fetchSpy = jest.spyOn(global, 'fetch').mockResolvedValue({ ok: true } as Response);
    const service = new EmailMailboxService(prisma as any);

    await service.disconnect({ tenantId: 'tenant-1', userId: 'seller-1', mailboxId: 'mailbox-1' });

    expect(fetchSpy).toHaveBeenCalledWith('https://oauth2.googleapis.com/revoke', expect.objectContaining({ body: new URLSearchParams({ token: 'access-token' }) }));
    expect(emailMailbox.update).toHaveBeenCalledWith(expect.objectContaining({ where: { id: 'mailbox-1' }, data: { accessToken: '', refreshToken: null, syncStatus: 'PAUSED', disconnectedAt: expect.any(Date) } }));
  });

  it('sends Gmail mail from the selected seller mailbox and reconciles provider ids', async () => {
    process.env.GOOGLE_CLIENT_ID = 'client-id';
    process.env.GOOGLE_CLIENT_SECRET = 'client-secret';
    const emailThread = {
      upsert: jest.fn().mockResolvedValue({ id: 'thread-local' }),
      findFirst: jest.fn().mockResolvedValue(null),
      update: jest.fn().mockResolvedValue({ id: 'thread-local' }),
    };
    const emailMessage = {
      findFirst: jest.fn().mockResolvedValue(null),
      create: jest.fn().mockResolvedValue({ id: 'message-local' }),
      update: jest.fn().mockResolvedValue({ id: 'message-local' }),
    };
    const fetchSpy = jest.spyOn(global, 'fetch').mockResolvedValue({ ok: true, json: async () => ({ id: 'gmail-message', threadId: 'gmail-thread' }) } as Response);
    const prisma = {
      ...providerActivationModels('GMAIL'),
      tenant: { findUnique: jest.fn().mockResolvedValue({ salesWorkflowSettings: { emailSendingEnabled: true } }) },
      emailMailbox: { findFirst: jest.fn().mockResolvedValue({ id: 'mailbox-1', provider: 'GOOGLE', email: 'seller@example.test', accessToken: 'token', expiresAt: new Date(Date.now() + 600_000), syncStatus: 'ACTIVE' }) },
      emailThread,
      emailMessage,
    };
    const service = new EmailMailboxService(prisma as any);

    await expect(service.send({ tenantId: 'tenant-1', userId: 'seller-1', mailboxId: 'mailbox-1', to: 'customer@example.test', subject: 'Follow-up', textBody: 'Checking in', idempotencyKey: 'step-1' })).resolves.toEqual({ threadId: 'thread-local', messageId: 'message-local' });

    expect(fetchSpy).toHaveBeenCalledWith('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', expect.objectContaining({ headers: expect.objectContaining({ Authorization: 'Bearer token' }) }));
    expect(emailMessage.update).toHaveBeenCalledWith(expect.objectContaining({ where: { id: 'message-local' }, data: expect.objectContaining({ providerMessageId: 'gmail-message', deliveryStatus: 'SENT' }) }));
  });

  it('sends Microsoft 365 mail through Graph and records the confirmed sent item', async () => {
    const emailThread = {
      upsert: jest.fn().mockResolvedValue({ id: 'thread-local' }),
      findFirst: jest.fn().mockResolvedValue(null),
      update: jest.fn().mockResolvedValue({ id: 'thread-local' }),
    };
    const emailMessage = {
      findFirst: jest.fn().mockResolvedValue(null),
      create: jest.fn().mockResolvedValue({ id: 'message-local' }),
      update: jest.fn().mockResolvedValue({ id: 'message-local' }),
    };
    const fetchSpy = jest.spyOn(global, 'fetch').mockResolvedValue({ ok: true, status: 202 } as Response);
    const prisma = {
      ...providerActivationModels('MICROSOFT_365'),
      tenant: { findUnique: jest.fn().mockResolvedValue({ salesWorkflowSettings: { emailSendingEnabled: true } }) },
      emailMailbox: { findFirst: jest.fn().mockResolvedValue({ id: 'mailbox-1', provider: 'MICROSOFT', email: 'seller@example.test', accessToken: 'token', expiresAt: new Date(Date.now() + 600_000), syncStatus: 'ACTIVE' }) },
      emailThread,
      emailMessage,
    };
    const service = new EmailMailboxService(prisma as any);

    await expect(service.send({ tenantId: 'tenant-1', userId: 'seller-1', mailboxId: 'mailbox-1', to: 'customer@example.test', subject: 'Follow-up', textBody: 'Checking in', idempotencyKey: 'step-2' })).resolves.toEqual({ threadId: 'thread-local', messageId: 'message-local' });

    expect(fetchSpy).toHaveBeenCalledWith('https://graph.microsoft.com/v1.0/me/sendMail', expect.objectContaining({ headers: expect.objectContaining({ Authorization: 'Bearer token', 'client-request-id': 'step-2' }) }));
    expect(emailMessage.update).toHaveBeenCalledWith(expect.objectContaining({ where: { id: 'message-local' }, data: expect.objectContaining({ deliveryStatus: 'SENT' }) }));
  });

  it('stores an explicit provider rejection as failed', async () => {
    process.env.GOOGLE_CLIENT_ID = 'client-id';
    process.env.GOOGLE_CLIENT_SECRET = 'client-secret';
    const emailMessage = {
      findFirst: jest.fn().mockResolvedValue(null),
      create: jest.fn().mockResolvedValue({ id: 'message-rejected' }),
      update: jest.fn().mockResolvedValue({}),
    };
    const prisma = {
      ...providerActivationModels('GMAIL'),
      tenant: { findUnique: jest.fn().mockResolvedValue({ salesWorkflowSettings: { emailSendingEnabled: true } }) },
      emailMailbox: { findFirst: jest.fn().mockResolvedValue({ id: 'mailbox-1', provider: 'GOOGLE', email: 'seller@example.test', accessToken: 'token', expiresAt: new Date(Date.now() + 600_000), syncStatus: 'ACTIVE' }) },
      emailThread: { upsert: jest.fn().mockResolvedValue({ id: 'thread-1' }), findFirst: jest.fn().mockResolvedValue(null), update: jest.fn().mockResolvedValue({ id: 'thread-1' }) },
      emailMessage,
    };
    jest.spyOn(global, 'fetch').mockResolvedValue({ ok: false, status: 403 } as Response);
    const service = new EmailMailboxService(prisma as any);

    await expect(service.send({ tenantId: 'tenant-1', userId: 'seller-1', mailboxId: 'mailbox-1', to: 'customer@example.test', subject: 'Follow-up', textBody: 'Checking in', idempotencyKey: 'rejected-1' })).rejects.toMatchObject({ name: 'EmailProviderRejectedError' });

    expect(emailMessage.update).toHaveBeenCalledWith(expect.objectContaining({ where: { id: 'message-rejected' }, data: expect.objectContaining({ deliveryStatus: 'FAILED', providerMetadata: expect.objectContaining({ correlationId: 'rejected-1', rejection: expect.stringContaining('HTTP 403') }) }) }));
  });

  it('marks a revoked provider authorization for reconnection and cancels mailbox sequences', async () => {
    process.env.GOOGLE_CLIENT_ID = 'client-id';
    process.env.GOOGLE_CLIENT_SECRET = 'client-secret';
    const emailMailbox = {
      findFirst: jest.fn().mockResolvedValue({ id: 'mailbox-1', provider: 'GOOGLE', email: 'seller@example.test', accessToken: 'token', expiresAt: new Date(Date.now() + 600_000), syncStatus: 'ACTIVE' }),
      update: jest.fn().mockResolvedValue({}),
    };
    const emailMessage = {
      findFirst: jest.fn().mockResolvedValue(null),
      create: jest.fn().mockResolvedValue({ id: 'message-revoked' }),
      update: jest.fn().mockResolvedValue({}),
    };
    const salesSequenceExecution = { findMany: jest.fn().mockResolvedValue([]) };
    const temporalCommand = { upsert: jest.fn().mockResolvedValue({}) };
    const prisma: Record<string, any> = {
      ...providerActivationModels('GMAIL'),
      tenant: { findUnique: jest.fn().mockResolvedValue({ salesWorkflowSettings: { emailSendingEnabled: true } }) },
      emailMailbox,
      emailThread: { upsert: jest.fn().mockResolvedValue({ id: 'thread-1' }), findFirst: jest.fn().mockResolvedValue(null), update: jest.fn().mockResolvedValue({ id: 'thread-1' }) },
      emailMessage,
      salesSequenceExecution,
      temporalCommand,
    };
    prisma.$transaction = jest.fn(async (callback: (transaction: Record<string, any>) => unknown) => callback(prisma));
    jest.spyOn(global, 'fetch').mockResolvedValue({ ok: false, status: 401 } as Response);
    const service = new EmailMailboxService(prisma as any);

    await expect(service.send({ tenantId: 'tenant-1', userId: 'seller-1', mailboxId: 'mailbox-1', to: 'customer@example.test', subject: 'Follow-up', textBody: 'Checking in', idempotencyKey: 'revoked-1' })).rejects.toMatchObject({ name: 'EmailProviderRejectedError', status: 401 });

    expect(emailMailbox.update).toHaveBeenCalledWith({ where: { id: 'mailbox-1' }, data: { syncStatus: 'NEEDS_REAUTH', lastSyncError: 'Provider authorization was rejected' } });
    expect(salesSequenceExecution.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({ tenantId: 'tenant-1', mailboxId: 'mailbox-1' }) }));
  });

  it('keeps a server-error outcome uncertain and blocks repeat until sync reconciles it', async () => {
    process.env.GOOGLE_CLIENT_ID = 'client-id';
    process.env.GOOGLE_CLIENT_SECRET = 'client-secret';
    const emailMessage = {
      findFirst: jest.fn().mockResolvedValueOnce(null).mockResolvedValueOnce({ id: 'message-uncertain', threadId: 'thread-1', deliveryStatus: 'UNKNOWN' }),
      create: jest.fn().mockResolvedValue({ id: 'message-uncertain' }),
      update: jest.fn().mockResolvedValue({}),
    };
    const prisma = {
      ...providerActivationModels('GMAIL'),
      tenant: { findUnique: jest.fn().mockResolvedValue({ salesWorkflowSettings: { emailSendingEnabled: true } }) },
      emailMailbox: { findFirst: jest.fn().mockResolvedValue({ id: 'mailbox-1', provider: 'GOOGLE', email: 'seller@example.test', accessToken: 'token', expiresAt: new Date(Date.now() + 600_000), syncStatus: 'ACTIVE' }) },
      emailThread: { upsert: jest.fn().mockResolvedValue({ id: 'thread-1' }), findFirst: jest.fn().mockResolvedValue(null), update: jest.fn().mockResolvedValue({ id: 'thread-1' }) },
      emailMessage,
    };
    const fetchMock = jest.spyOn(global, 'fetch').mockResolvedValue({ ok: false, status: 503 } as Response);
    const service = new EmailMailboxService(prisma as any);
    const input = { tenantId: 'tenant-1', userId: 'seller-1', mailboxId: 'mailbox-1', to: 'customer@example.test', subject: 'Follow-up', textBody: 'Checking in', idempotencyKey: 'uncertain-1' };

    await expect(service.send(input)).rejects.toMatchObject({ name: 'EmailProviderOutcomeUnknownError' });
    expect(emailMessage.update).toHaveBeenCalledWith(expect.objectContaining({ where: { id: 'message-uncertain' }, data: expect.objectContaining({ deliveryStatus: 'UNKNOWN' }) }));
    await expect(service.send(input)).rejects.toThrow('synchronize the mailbox before retrying');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('keeps local outbound messages in the shared thread store without calling a provider', async () => {
    process.env.NODE_ENV = 'test';
    process.env.EMAIL_LOCAL_SANDBOX_ENABLED = 'true';
    const emailThread = { upsert: jest.fn().mockResolvedValue({ id: 'thread-local' }), findFirst: jest.fn().mockResolvedValue(null), update: jest.fn().mockResolvedValue({ id: 'thread-local' }) };
    const emailMessage = { findFirst: jest.fn().mockResolvedValue(null), create: jest.fn().mockResolvedValue({ id: 'message-local' }), update: jest.fn().mockResolvedValue({ id: 'message-local' }) };
    const prisma = {
      emailMailbox: { findFirst: jest.fn().mockResolvedValue({ id: 'mailbox-local', provider: 'LOCAL', email: 'seller@local.flowforge.test', syncStatus: 'ACTIVE' }) },
      emailThread,
      emailMessage,
    };
    const fetchSpy = jest.spyOn(global, 'fetch');
    const service = new EmailMailboxService(prisma as any);

    await expect(service.send({ tenantId: 'tenant-1', userId: 'seller-1', mailboxId: 'mailbox-local', to: 'customer@example.test', subject: 'Local test', textBody: 'No external delivery', idempotencyKey: 'local-send-1' }))
      .resolves.toEqual({ threadId: 'thread-local', messageId: 'message-local' });

    expect(fetchSpy).not.toHaveBeenCalled();
    expect(emailMessage.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ deliveryStatus: 'SENDING', providerMetadata: { correlationId: 'local-send-1', sandbox: true } }) }));
    expect(emailMessage.update).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ deliveryStatus: 'SENT', providerMessageId: 'local-outbound:local-send-1' }) }));
  });

  it('rejects sandbox use in production even when its environment flag is set', async () => {
    process.env.NODE_ENV = 'production';
    process.env.EMAIL_LOCAL_SANDBOX_ENABLED = 'true';
    const service = new EmailMailboxService({} as any);
    expect(() => service.onModuleInit()).toThrow('cannot be true in production');
    await expect(service.createLocalMailbox({ tenantId: 'tenant-1', userId: 'seller-1' })).rejects.toThrow('forbidden in production');
  });

  it('keeps the local mailbox unavailable when the feature flag is absent', () => {
    process.env.NODE_ENV = 'development';
    delete process.env.EMAIL_LOCAL_SANDBOX_ENABLED;
    const service = new EmailMailboxService({} as any);
    expect(service.localSandboxAvailability()).toEqual({ enabled: false });
  });

  it('injects one tenant-local inbound message into the shared mailbox thread store', async () => {
    process.env.NODE_ENV = 'test';
    process.env.EMAIL_LOCAL_SANDBOX_ENABLED = 'true';
    const tx = {
      emailThread: { upsert: jest.fn().mockResolvedValue({ id: 'thread-inbound' }) },
      emailMessage: { create: jest.fn().mockResolvedValue({ id: 'message-inbound' }) },
    };
    const prisma = {
      emailMailbox: { findFirst: jest.fn().mockResolvedValue({ id: 'mailbox-local', tenantId: 'tenant-1', email: 'seller@local.flowforge.test' }) },
      emailMessage: { findFirst: jest.fn().mockResolvedValue(null) },
      lead: { findMany: jest.fn().mockResolvedValue([{ id: 'lead-1' }]) },
      contact: { findMany: jest.fn().mockResolvedValue([]) },
      $transaction: jest.fn((callback: (client: any) => Promise<unknown>) => callback(tx)),
    };
    const service = new EmailMailboxService(prisma as any);

    await expect(service.injectLocalReceived({ tenantId: 'tenant-1', userId: 'seller-1', mailboxId: 'mailbox-local', fromEmail: 'lead@example.test', subject: 'Reply', textBody: 'Local inbound', idempotencyKey: 'inbound-1' }))
      .resolves.toMatchObject({ threadId: 'thread-inbound', messageId: 'message-inbound', duplicate: false });
    expect(tx.emailThread.upsert).toHaveBeenCalledWith(expect.objectContaining({ create: expect.objectContaining({ tenantId: 'tenant-1', leadId: 'lead-1', associationStatus: 'LINKED' }) }));
    expect(tx.emailMessage.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ direction: 'INBOUND', deliveryStatus: 'QUEUED', toEmails: ['seller@local.flowforge.test'] }) }));
  });

  it('synchronizes staged inbound local messages once and advances the local cursor', async () => {
    process.env.NODE_ENV = 'test';
    process.env.EMAIL_LOCAL_SANDBOX_ENABLED = 'true';
    const message = { id: 'message-inbound', providerMetadata: { sandbox: true, synced: false } };
    const emailMailbox = { findFirst: jest.fn().mockResolvedValue({ id: 'mailbox-local', provider: 'LOCAL', syncStatus: 'ACTIVE' }), update: jest.fn().mockResolvedValue({}) };
    const emailMessage = { findMany: jest.fn().mockResolvedValueOnce([message]).mockResolvedValueOnce([]), update: jest.fn().mockResolvedValue({}) };
    const fetchSpy = jest.spyOn(global, 'fetch');
    const service = new EmailMailboxService({ emailMailbox, emailMessage } as any);

    await expect(service.syncMailbox({ tenantId: 'tenant-1', userId: 'seller-1', mailboxId: 'mailbox-local' })).resolves.toMatchObject({ imported: 1 });
    await expect(service.syncMailbox({ tenantId: 'tenant-1', userId: 'seller-1', mailboxId: 'mailbox-local' })).resolves.toMatchObject({ imported: 0 });
    expect(emailMessage.update).toHaveBeenCalledWith(expect.objectContaining({ where: { id: 'message-inbound' }, data: expect.objectContaining({ deliveryStatus: 'RECEIVED', providerMetadata: expect.objectContaining({ synced: true }) }) }));
    expect(emailMailbox.update).toHaveBeenCalledWith(expect.objectContaining({ data: { syncCursor: 'message-inbound' } }));
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('rejects an inbound injection whose mailbox is outside the authenticated tenant', async () => {
    process.env.NODE_ENV = 'test';
    process.env.EMAIL_LOCAL_SANDBOX_ENABLED = 'true';
    const emailMailbox = { findFirst: jest.fn().mockResolvedValue(null) };
    const emailMessage = { findFirst: jest.fn(), create: jest.fn() };
    const service = new EmailMailboxService({ emailMailbox, emailMessage } as any);
    await expect(service.injectLocalReceived({ tenantId: 'tenant-1', userId: 'user-1', mailboxId: 'foreign-mailbox', fromEmail: 'lead@example.test', subject: 'Reply', textBody: 'Message', idempotencyKey: 'cross-tenant' })).rejects.toThrow('not found for this user and tenant');
    expect(emailMessage.findFirst).not.toHaveBeenCalled();
    expect(emailMessage.create).not.toHaveBeenCalled();
  });

  it('records a sync failure and successfully resumes from the saved cursor on retry', async () => {
    const mailbox = { id: 'mailbox-1', provider: 'GOOGLE', email: 'seller@example.test', accessToken: 'token', refreshToken: 'refresh', expiresAt: new Date(Date.now() + 600_000), syncCursor: 'history-10', syncStatus: 'ACTIVE' };
    const emailMailbox = {
      findFirst: jest.fn().mockResolvedValue(mailbox),
      update: jest.fn().mockResolvedValue({}),
    };
    const tenant = { findUnique: jest.fn().mockResolvedValue({ salesWorkflowSettings: { emailSyncEnabled: true } }) };
    const service = new EmailMailboxService({ tenant, ...providerActivationModels('GMAIL'), emailMailbox } as any);
    jest.spyOn(service as any, 'syncGmail').mockRejectedValueOnce(new Error('temporary provider outage')).mockResolvedValueOnce(1);

    await expect(service.syncMailbox({ tenantId: 'tenant-1', userId: 'seller-1', mailboxId: 'mailbox-1' })).rejects.toThrow('temporary provider outage');
    await expect(service.syncMailbox({ tenantId: 'tenant-1', userId: 'seller-1', mailboxId: 'mailbox-1' })).resolves.toMatchObject({ imported: 1 });

    expect(emailMailbox.update).toHaveBeenNthCalledWith(1, { where: { id: 'mailbox-1' }, data: { syncStatus: 'ERROR', lastSyncError: 'temporary provider outage' } });
    expect(emailMailbox.update).toHaveBeenNthCalledWith(2, expect.objectContaining({ where: { id: 'mailbox-1' }, data: expect.objectContaining({ syncStatus: 'ACTIVE', lastSyncError: null, lastSyncedAt: expect.any(Date) }) }));
  });
});
