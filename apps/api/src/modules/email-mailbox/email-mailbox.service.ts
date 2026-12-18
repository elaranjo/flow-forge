import { createHmac, randomBytes, timingSafeEqual, randomUUID } from 'node:crypto';
import { Injectable, OnModuleInit, Optional } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { eventBus } from '../../realtime/event-bus';
import { emailMailboxSyncDuration, emailMailboxSyncTotal, emailSendTotal } from '../../metrics/business-metrics';
import { EmailMailboxAdapterRegistry, EmailProviderRejectedError } from './email-mailbox.adapters';
import { CustomerTimelineService } from '../activity/customer-timeline.service';
import { isProviderCapabilityEnabled } from '../provider-activation/provider-activation.utils';

export type MailboxProvider = 'GOOGLE' | 'MICROSOFT' | 'LOCAL';
export type OAuthMailboxProvider = Exclude<MailboxProvider, 'LOCAL'>;

const GOOGLE_SCOPES = [
  'https://www.googleapis.com/auth/gmail.send',
  'https://www.googleapis.com/auth/gmail.readonly',
  'https://www.googleapis.com/auth/userinfo.email',
];
const MICROSOFT_SCOPES = ['offline_access', 'Mail.Read', 'Mail.Send', 'User.Read'];

export class EmailRecipientSuppressedError extends Error {
  constructor() {
    super('Email recipient opted out of further messages');
    this.name = 'EmailRecipientSuppressedError';
  }
}

@Injectable()
export class EmailMailboxService implements OnModuleInit {
  private readonly adapters = new EmailMailboxAdapterRegistry<any>();

  constructor(private readonly prisma: PrismaService, @Optional() private readonly timeline?: CustomerTimelineService) {}

  onModuleInit(): void {
    if (process.env.EMAIL_LOCAL_SANDBOX_ENABLED === 'true' && process.env.NODE_ENV === 'production') {
      throw new Error('EMAIL_LOCAL_SANDBOX_ENABLED cannot be true in production.');
    }
  }

  localSandboxAvailability(): { enabled: boolean } {
    return { enabled: this.isLocalSandboxEnabled() };
  }

  private isLocalSandboxEnabled(): boolean {
    return process.env.EMAIL_LOCAL_SANDBOX_ENABLED === 'true' && ['development', 'test'].includes(process.env.NODE_ENV ?? '');
  }

  private assertLocalSandboxEnabled(): void {
    if (process.env.NODE_ENV === 'production' && process.env.EMAIL_LOCAL_SANDBOX_ENABLED === 'true') {
      throw new Error('The local email sandbox is forbidden in production.');
    }
    if (!this.isLocalSandboxEnabled()) throw new Error('The local email sandbox is disabled.');
  }

  private config(provider: OAuthMailboxProvider) {
    const microsoft = provider === 'MICROSOFT';
    const clientId = process.env[microsoft ? 'OUTLOOK_CLIENT_ID' : 'GOOGLE_CLIENT_ID'];
    const clientSecret = process.env[microsoft ? 'OUTLOOK_CLIENT_SECRET' : 'GOOGLE_CLIENT_SECRET'];
    if (!clientId || !clientSecret) throw new Error(`${provider} email OAuth is not configured`);
    const callbackBase = (process.env.EMAIL_MAILBOX_CALLBACK_URL || `${process.env.APP_URL || 'http://localhost:3006'}/api/email-mailboxes/oauth/callback`).replace(/\/$/, '');
    return {
      clientId,
      clientSecret,
      redirectUri: `${callbackBase}/${provider}`,
      scopes: microsoft ? MICROSOFT_SCOPES : GOOGLE_SCOPES,
    };
  }

  private stateSecret(): string {
    const secret = process.env.JWT_SECRET;
    if (!secret || secret.length < 32) throw new Error('JWT_SECRET with at least 32 characters is required for mailbox OAuth');
    return secret;
  }

  private async featureEnabled(tenantId: string, feature: 'emailSyncEnabled' | 'emailSendingEnabled'): Promise<boolean> {
    const tenant = await this.prisma.tenant.findUnique({ where: { id: tenantId }, select: { salesWorkflowSettings: true } });
    const settings = (tenant?.salesWorkflowSettings ?? {}) as Record<string, unknown>;
    return settings[feature] === true;
  }

  async createAuthorizationUrl(params: { tenantId: string; userId: string; provider: OAuthMailboxProvider }): Promise<string> {
    const config = this.config(params.provider);
    const payload = Buffer.from(JSON.stringify({ ...params, nonce: randomBytes(16).toString('hex'), exp: Date.now() + 10 * 60_000 })).toString('base64url');
    const signature = createHmac('sha256', this.stateSecret()).update(payload).digest('base64url');
    const state = `${payload}.${signature}`;
    const microsoft = params.provider === 'MICROSOFT';
    const url = new URL(microsoft ? 'https://login.microsoftonline.com/common/oauth2/v2.0/authorize' : 'https://accounts.google.com/o/oauth2/v2/auth');
    url.searchParams.set('client_id', config.clientId);
    url.searchParams.set('redirect_uri', config.redirectUri);
    url.searchParams.set('response_type', 'code');
    url.searchParams.set('scope', config.scopes.join(' '));
    url.searchParams.set('state', state);
    if (microsoft) url.searchParams.set('response_mode', 'query');
    else {
      url.searchParams.set('access_type', 'offline');
      url.searchParams.set('prompt', 'consent');
    }
    return url.toString();
  }

  private verifyState(state: string, provider: OAuthMailboxProvider): { tenantId: string; userId: string } {
    const [payload, supplied, extra] = state.split('.');
    if (!payload || !supplied || extra) throw new Error('Invalid mailbox OAuth state');
    const expected = createHmac('sha256', this.stateSecret()).update(payload).digest();
    let actual: Buffer;
    try { actual = Buffer.from(supplied, 'base64url'); } catch { throw new Error('Invalid mailbox OAuth state'); }
    if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) throw new Error('Invalid mailbox OAuth state signature');
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as { tenantId?: string; userId?: string; provider?: string; exp?: number };
    if (!data.tenantId || !data.userId || data.provider !== provider || !data.exp || data.exp < Date.now()) throw new Error('Expired or mismatched mailbox OAuth state');
    return { tenantId: data.tenantId, userId: data.userId };
  }

  async completeAuthorization(params: { provider: OAuthMailboxProvider; code: string; state: string }): Promise<{ tenantId: string; userId: string; email: string }> {
    const owner = this.verifyState(params.state, params.provider);
    const config = this.config(params.provider);
    const microsoft = params.provider === 'MICROSOFT';
    const tokenUrl = microsoft ? 'https://login.microsoftonline.com/common/oauth2/v2.0/token' : 'https://oauth2.googleapis.com/token';
    const tokenResponse = await fetch(tokenUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: config.clientId,
        client_secret: config.clientSecret,
        code: params.code,
        redirect_uri: config.redirectUri,
        grant_type: 'authorization_code',
        ...(microsoft ? { scope: config.scopes.join(' ') } : {}),
      }),
    });
    const tokens = await tokenResponse.json() as { access_token?: string; refresh_token?: string; expires_in?: number; scope?: string; error_description?: string };
    if (!tokenResponse.ok || !tokens.access_token) throw new Error(tokens.error_description || `Failed to exchange ${params.provider} authorization code`);

    const profileResponse = await fetch(microsoft ? 'https://graph.microsoft.com/v1.0/me?$select=mail,userPrincipalName' : 'https://gmail.googleapis.com/gmail/v1/users/me/profile', {
      headers: { Authorization: `Bearer ${tokens.access_token}` },
    });
    const profile = await profileResponse.json() as { emailAddress?: string; mail?: string | null; userPrincipalName?: string };
    if (!profileResponse.ok) throw new Error(`Could not read ${params.provider} mailbox profile`);
    const email = microsoft ? (profile.mail || profile.userPrincipalName) : profile.emailAddress;
    if (!email) throw new Error(`${params.provider} did not return a mailbox address`);
    const scopes = tokens.scope?.split(' ') ?? config.scopes;
    const data = {
      accessToken: tokens.access_token,
      ...(tokens.refresh_token ? { refreshToken: tokens.refresh_token } : {}),
      expiresAt: tokens.expires_in ? new Date(Date.now() + tokens.expires_in * 1000) : null,
      scopes,
      syncStatus: 'ACTIVE' as const,
      disconnectedAt: null,
      lastSyncError: null,
    };
    const existing = await this.prisma.emailMailbox.findFirst({ where: { tenantId: owner.tenantId, provider: params.provider, email: email.toLowerCase() } });
    if (existing && existing.userId !== owner.userId) throw new Error('This mailbox is already connected by another user in the tenant');
    if (existing) await this.prisma.emailMailbox.update({ where: { id: existing.id }, data });
    else await this.prisma.emailMailbox.create({ data: { ...owner, provider: params.provider, email: email.toLowerCase(), ...data } });
    return { ...owner, email: email.toLowerCase() };
  }

  async listForUser(params: { tenantId: string; userId: string }) {
    return this.prisma.emailMailbox.findMany({
      where: params,
      select: { id: true, provider: true, email: true, scopes: true, syncStatus: true, lastSyncedAt: true, lastSyncError: true, disconnectedAt: true },
      orderBy: { createdAt: 'desc' },
    });
  }

  async createLocalMailbox(params: { tenantId: string; userId: string }) {
    this.assertLocalSandboxEnabled();
    const user = await this.prisma.user.findFirst({ where: { id: params.userId, tenantId: params.tenantId }, select: { id: true } });
    if (!user) throw new Error('User not found in tenant');
    const email = `${user.id}@local.flowforge.test`;
    return this.prisma.emailMailbox.upsert({
      where: { tenantId_provider_email: { tenantId: params.tenantId, provider: 'LOCAL', email } },
      create: { tenantId: params.tenantId, userId: params.userId, provider: 'LOCAL', email, accessToken: 'local-sandbox-no-token', refreshToken: null, scopes: [], syncStatus: 'ACTIVE' },
      update: { userId: params.userId, syncStatus: 'ACTIVE', disconnectedAt: null, lastSyncError: null },
      select: { id: true, provider: true, email: true, scopes: true, syncStatus: true, lastSyncedAt: true, lastSyncError: true, disconnectedAt: true },
    });
  }

  private async getAccessToken(mailbox: any): Promise<string> {
    if (mailbox.expiresAt && mailbox.expiresAt.getTime() > Date.now() + 120_000) return mailbox.accessToken;
    if (!mailbox.refreshToken) throw new Error('Mailbox requires reconnection');
    const config = this.config(mailbox.provider);
    const microsoft = mailbox.provider === 'MICROSOFT';
    const response = await fetch(microsoft ? 'https://login.microsoftonline.com/common/oauth2/v2.0/token' : 'https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ client_id: config.clientId, client_secret: config.clientSecret, refresh_token: mailbox.refreshToken, grant_type: 'refresh_token', ...(microsoft ? { scope: config.scopes.join(' ') } : {}) }),
    });
    const result = await response.json() as { access_token?: string; refresh_token?: string; expires_in?: number; error_description?: string };
    if (!response.ok || !result.access_token) {
      await this.prisma.emailMailbox.update({ where: { id: mailbox.id }, data: { syncStatus: 'NEEDS_REAUTH', lastSyncError: 'OAuth token refresh failed' } });
      throw new Error('Mailbox requires reconnection');
    }
    await this.prisma.emailMailbox.update({ where: { id: mailbox.id }, data: { accessToken: result.access_token, ...(result.refresh_token ? { refreshToken: result.refresh_token } : {}), expiresAt: result.expires_in ? new Date(Date.now() + result.expires_in * 1000) : null, syncStatus: 'ACTIVE', lastSyncError: null } });
    return result.access_token;
  }

  async send(params: { tenantId: string; userId: string; mailboxId: string; to: string; subject: string; textBody: string; leadId?: string; dealId?: string; idempotencyKey?: string }): Promise<{ threadId: string; messageId: string }> {
    const sandboxEnabled = this.isLocalSandboxEnabled();
    if (!sandboxEnabled && !await this.featureEnabled(params.tenantId, 'emailSendingEnabled')) throw new Error('Email sending is disabled for this tenant');
    const mailbox = await this.prisma.emailMailbox.findFirst({ where: { id: params.mailboxId, tenantId: params.tenantId, userId: params.userId, syncStatus: 'ACTIVE', disconnectedAt: null } });
    if (!mailbox) throw new Error('Active mailbox not found for this user');
    const local = mailbox.provider === 'LOCAL';
    if (local) this.assertLocalSandboxEnabled();
    else {
      if (!await this.featureEnabled(params.tenantId, 'emailSendingEnabled')) throw new Error('Email sending is disabled for this tenant');
      const provider = mailbox.provider === 'GOOGLE' ? 'GMAIL' : 'MICROSOFT_365';
      if (!await isProviderCapabilityEnabled(this.prisma, params.tenantId, provider, 'sendEnabled')) throw new Error(`Email sending for ${provider} is not accepted and enabled for this tenant and environment`);
    }
    if (params.leadId && !await this.prisma.lead.findFirst({ where: { id: params.leadId, tenantId: params.tenantId }, select: { id: true } })) throw new Error('Lead not found in tenant');
    if (params.dealId && !await this.prisma.deal.findFirst({ where: { id: params.dealId, tenantId: params.tenantId }, select: { id: true } })) throw new Error('Deal not found in tenant');
    const accessToken = local ? '' : await this.getAccessToken(mailbox);
    const correlationId = params.idempotencyKey || randomUUID();
    const previous = await (this.prisma as any).emailMessage.findFirst({ where: { mailboxId: mailbox.id, providerMetadata: { path: ['correlationId'], equals: correlationId } }, select: { id: true, threadId: true, deliveryStatus: true } });
    if (previous) {
      if (previous.deliveryStatus === 'SENT') return { threadId: previous.threadId, messageId: previous.id };
      throw new Error('A previous delivery attempt is unresolved; synchronize the mailbox before retrying');
    }
    await this.assertRecipientNotSuppressed(params.tenantId, params.to);
    const reservedMessageId = `${local ? 'local-outbound' : 'flowforge'}:${correlationId}`;
    let externalMessageId = reservedMessageId;
    let externalThreadId = local ? `local-thread:${correlationId}` : `pending:${correlationId}`;
    const thread = await this.prisma.emailThread.upsert({
      where: { mailboxId_externalThreadId: { mailboxId: mailbox.id, externalThreadId: externalThreadId } },
      create: { tenantId: params.tenantId, mailboxId: mailbox.id, externalThreadId, subject: params.subject, lastMessageAt: new Date(), associationStatus: params.leadId || params.dealId ? 'LINKED' : 'UNLINKED', leadId: params.leadId, dealId: params.dealId },
      update: { subject: params.subject, lastMessageAt: new Date(), ...(params.leadId ? { leadId: params.leadId, associationStatus: 'LINKED' } : {}), ...(params.dealId ? { dealId: params.dealId, associationStatus: 'LINKED' } : {}) },
    });
    const message = await this.prisma.emailMessage.create({
      data: { tenantId: params.tenantId, mailboxId: mailbox.id, threadId: thread.id, providerMessageId: reservedMessageId, direction: 'OUTBOUND', deliveryStatus: 'SENDING', fromEmail: mailbox.email, toEmails: [params.to], subject: params.subject, textBody: params.textBody, providerMetadata: { correlationId, ...(local ? { sandbox: true } : {}) } },
    });
    try {
      await this.assertRecipientNotSuppressed(params.tenantId, params.to);
      const sent = await this.adapters.get(mailbox.provider).send({ mailbox, accessToken, to: params.to, subject: params.subject, textBody: params.textBody, correlationId });
      externalMessageId = sent.externalMessageId ?? externalMessageId;
      externalThreadId = sent.externalThreadId ?? externalThreadId;
    } catch (error) {
      const suppressed = error instanceof EmailRecipientSuppressedError;
      const rejected = error instanceof EmailProviderRejectedError;
      const failed = suppressed || rejected;
      emailSendTotal.add(1, { provider: mailbox.provider, status: failed ? 'failed' : 'unknown' });
      await this.prisma.emailMessage.update({ where: { id: message.id }, data: { deliveryStatus: failed ? 'FAILED' : 'UNKNOWN', providerMetadata: { correlationId, ...(local ? { sandbox: true } : {}), ...(suppressed ? { blockedReason: 'RECIPIENT_OPT_OUT' } : {}), ...(rejected ? { rejection: error.message } : {}) } } });
      if (rejected && error.status === 401) {
        await this.prisma.emailMailbox.update({ where: { id: mailbox.id }, data: { syncStatus: 'NEEDS_REAUTH', lastSyncError: 'Provider authorization was rejected' } });
        await this.cancelSequenceRuns({ tenantId: params.tenantId, reason: 'MAILBOX_REAUTH_REQUIRED', filter: { mailboxId: mailbox.id } });
      }
      throw error;
    }
    const existingProviderThread = await this.prisma.emailThread.findFirst({ where: { mailboxId: mailbox.id, externalThreadId } });
    const updatedThread = existingProviderThread && existingProviderThread.id !== thread.id
      ? existingProviderThread
      : await this.prisma.emailThread.update({ where: { id: thread.id }, data: { externalThreadId, lastMessageAt: new Date() } });
    const updatedMessage = await this.prisma.emailMessage.update({ where: { id: message.id }, data: { providerMessageId: externalMessageId, threadId: updatedThread.id, deliveryStatus: 'SENT', sentAt: new Date() } });
    if (this.timeline) {
      const [lead, deal] = await Promise.all([
        params.leadId ? this.prisma.lead.findFirst({ where: { id: params.leadId, tenantId: params.tenantId }, select: { id: true, companyId: true, contactId: true } }) : null,
        params.dealId ? this.prisma.deal.findFirst({ where: { id: params.dealId, tenantId: params.tenantId }, select: { id: true, companyId: true, contactId: true, leadId: true } }) : null,
      ]);
      const relatedLead = lead ?? (deal?.leadId ? await this.prisma.lead.findFirst({ where: { id: deal.leadId, tenantId: params.tenantId }, select: { id: true, companyId: true, contactId: true } }) : null);
      const contactId = deal?.contactId ?? relatedLead?.contactId ?? null;
      const contact = contactId ? await this.prisma.contact.findFirst({ where: { id: contactId, tenantId: params.tenantId }, select: { id: true, companyId: true } }) : null;
      await this.timeline.record({ tenantId: params.tenantId, sourceType: 'EMAIL', sourceId: updatedMessage.id, eventType: 'email_outbound', occurredAt: updatedMessage.sentAt ?? updatedMessage.createdAt,
        actorUserId: params.userId, channel: 'EMAIL', contactId: contact?.id ?? null,
        companyId: deal?.companyId ?? lead?.companyId ?? contact?.companyId ?? null,
        leadId: relatedLead?.id ?? null, dealId: deal?.id ?? null,
        metadata: { threadId: updatedThread.id, mailboxId: mailbox.id, direction: 'OUTBOUND' } });
    }
    emailSendTotal.add(1, { provider: mailbox.provider, status: 'sent' });
    return { threadId: updatedThread.id, messageId: updatedMessage.id };
  }

  async syncMailbox(params: { tenantId: string; userId: string; mailboxId: string }): Promise<{ imported: number; syncedAt: Date }> {
    const startedAt = Date.now();
    const sandboxEnabled = this.isLocalSandboxEnabled();
    if (!sandboxEnabled && !await this.featureEnabled(params.tenantId, 'emailSyncEnabled')) throw new Error('Email synchronization is disabled for this tenant');
    const mailbox = await this.prisma.emailMailbox.findFirst({ where: { id: params.mailboxId, tenantId: params.tenantId, userId: params.userId, syncStatus: 'ACTIVE', disconnectedAt: null } });
    if (!mailbox) throw new Error('Active mailbox not found for this user');
    const local = mailbox.provider === 'LOCAL';
    if (local) this.assertLocalSandboxEnabled();
    else {
      if (!await this.featureEnabled(params.tenantId, 'emailSyncEnabled')) throw new Error('Email synchronization is disabled for this tenant');
      const provider = mailbox.provider === 'GOOGLE' ? 'GMAIL' : 'MICROSOFT_365';
      if (!await isProviderCapabilityEnabled(this.prisma, params.tenantId, provider, 'syncEnabled')) throw new Error(`Email synchronization for ${provider} is not accepted and enabled for this tenant and environment`);
    }
    let imported = 0;
    try {
      const token = local ? '' : await this.getAccessToken(mailbox);
      imported = await this.adapters.get(mailbox.provider).sync({
        mailbox,
        accessToken: token,
        syncGoogle: (currentMailbox, accessToken) => this.syncGmail(currentMailbox, accessToken),
        syncMicrosoft: (currentMailbox, accessToken) => this.syncMicrosoft(currentMailbox, accessToken),
        syncLocal: (currentMailbox) => this.syncLocalMailbox(currentMailbox),
      });
      if (this.timeline) await this.recordRecentMailboxMessages(mailbox.id, params.tenantId, params.userId, startedAt);
      const syncedAt = new Date();
      await this.prisma.emailMailbox.update({ where: { id: mailbox.id }, data: { syncStatus: 'ACTIVE', lastSyncedAt: syncedAt, lastSyncError: null } });
      emailMailboxSyncTotal.add(1, { provider: mailbox.provider, status: 'success' });
      emailMailboxSyncDuration.record((Date.now() - startedAt) / 1000, { provider: mailbox.provider });
      return { imported, syncedAt };
    } catch (error) {
      if (!(error instanceof Error && error.message === 'Mailbox requires reconnection')) {
        await this.prisma.emailMailbox.update({ where: { id: mailbox.id }, data: { syncStatus: 'ERROR', lastSyncError: error instanceof Error ? error.message : 'Mailbox sync failed' } });
      }
      emailMailboxSyncTotal.add(1, { provider: mailbox.provider, status: 'failure' });
      emailMailboxSyncDuration.record((Date.now() - startedAt) / 1000, { provider: mailbox.provider });
      throw error;
    }
  }

  private async recordRecentMailboxMessages(mailboxId: string, tenantId: string, userId: string, startedAt: number): Promise<void> {
    const messages = await this.prisma.emailMessage.findMany({
      where: { mailboxId, tenantId, createdAt: { gte: new Date(startedAt) } },
      select: { id: true, direction: true, sentAt: true, receivedAt: true, createdAt: true, thread: { select: { id: true, contactId: true, leadId: true, dealId: true } } },
    });
    for (const message of messages) {
      const [contact, lead, deal] = await Promise.all([
        message.thread.contactId ? this.prisma.contact.findFirst({ where: { id: message.thread.contactId, tenantId }, select: { id: true, companyId: true } }) : null,
        message.thread.leadId ? this.prisma.lead.findFirst({ where: { id: message.thread.leadId, tenantId }, select: { id: true, companyId: true, contactId: true } }) : null,
        message.thread.dealId ? this.prisma.deal.findFirst({ where: { id: message.thread.dealId, tenantId }, select: { id: true, companyId: true, contactId: true, leadId: true } }) : null,
      ]);
      const relatedLead = lead ?? (deal?.leadId ? await this.prisma.lead.findFirst({ where: { id: deal.leadId, tenantId }, select: { id: true, companyId: true, contactId: true } }) : null);
      const contactId = contact?.id ?? deal?.contactId ?? relatedLead?.contactId ?? null;
      const linkedContact = contact ?? (contactId ? await this.prisma.contact.findFirst({ where: { id: contactId, tenantId }, select: { id: true, companyId: true } }) : null);
      await this.timeline?.record({ tenantId, sourceType: 'EMAIL', sourceId: message.id,
        eventType: `email_${message.direction.toLowerCase()}`, occurredAt: message.sentAt ?? message.receivedAt ?? message.createdAt,
        actorUserId: userId, channel: 'EMAIL', contactId: linkedContact?.id ?? null,
        companyId: deal?.companyId ?? lead?.companyId ?? linkedContact?.companyId ?? null,
        leadId: relatedLead?.id ?? null, dealId: deal?.id ?? null,
        metadata: { threadId: message.thread.id, mailboxId, direction: message.direction } });
    }
  }

  private async syncLocalMailbox(mailbox: { id: string; tenantId: string }): Promise<number> {
    const pending = await this.prisma.emailMessage.findMany({
      where: { mailboxId: mailbox.id, tenantId: mailbox.tenantId, direction: 'INBOUND', deliveryStatus: 'QUEUED' },
      orderBy: { createdAt: 'asc' },
    });
    for (const message of pending) {
      const metadata = (message.providerMetadata ?? {}) as Record<string, unknown>;
      await this.prisma.emailMessage.update({
        where: { id: message.id },
        data: { deliveryStatus: 'RECEIVED', providerMetadata: { ...metadata, synced: true } },
      });
    }
    if (pending.length) {
      await this.prisma.emailMailbox.update({ where: { id: mailbox.id }, data: { syncCursor: pending[pending.length - 1].id } });
    }
    return pending.length;
  }

  async injectLocalReceived(params: {
    tenantId: string;
    userId: string;
    mailboxId: string;
    fromEmail: string;
    subject: string;
    textBody: string;
    idempotencyKey: string;
    threadKey?: string;
  }): Promise<{ threadId: string; messageId: string; duplicate: boolean }> {
    this.assertLocalSandboxEnabled();
    const mailbox = await this.prisma.emailMailbox.findFirst({
      where: { id: params.mailboxId, tenantId: params.tenantId, userId: params.userId, provider: 'LOCAL', syncStatus: 'ACTIVE', disconnectedAt: null },
      select: { id: true, tenantId: true, email: true },
    });
    if (!mailbox) throw new Error('Active local mailbox not found for this user and tenant');
    if (!params.idempotencyKey || params.idempotencyKey.length > 128) throw new Error('A valid idempotency key is required');
    const providerMessageId = `local-inbound:${params.idempotencyKey}`;
    const previous = await this.prisma.emailMessage.findFirst({ where: { mailboxId: mailbox.id, providerMessageId }, select: { id: true, threadId: true } });
    if (previous) return { threadId: previous.threadId, messageId: previous.id, duplicate: true };

    const [leads, contacts] = await Promise.all([
      this.prisma.lead.findMany({ where: { tenantId: params.tenantId, email: { equals: params.fromEmail, mode: 'insensitive' }, mergedIntoId: null }, select: { id: true } }),
      this.prisma.contact.findMany({ where: { tenantId: params.tenantId, email: { equals: params.fromEmail, mode: 'insensitive' } }, select: { id: true } }),
    ]);
    const matches = [...leads.map((lead) => ({ type: 'LEAD' as const, id: lead.id })), ...contacts.map((contact) => ({ type: 'CONTACT' as const, id: contact.id }))];
    const match = matches.length === 1 ? matches[0] : null;
    const threadKey = (params.threadKey || params.idempotencyKey).slice(0, 128);
    const externalThreadId = `local-thread:${threadKey}`;
    const now = new Date();
    try {
      const created = await this.prisma.$transaction(async (tx) => {
        const thread = await tx.emailThread.upsert({
          where: { mailboxId_externalThreadId: { mailboxId: mailbox.id, externalThreadId } },
          create: {
            tenantId: mailbox.tenantId,
            mailboxId: mailbox.id,
            externalThreadId,
            subject: params.subject,
            participants: [params.fromEmail, mailbox.email],
            lastMessageAt: now,
            associationStatus: match ? 'LINKED' : 'NEEDS_REVIEW',
            ...(match?.type === 'LEAD' ? { leadId: match.id } : {}),
            ...(match?.type === 'CONTACT' ? { contactId: match.id } : {}),
          },
          update: { subject: params.subject, lastMessageAt: now, ...(match?.type === 'LEAD' ? { leadId: match.id, associationStatus: 'LINKED' } : {}), ...(match?.type === 'CONTACT' ? { contactId: match.id, associationStatus: 'LINKED' } : {}) },
        });
        const message = await tx.emailMessage.create({
          data: {
            tenantId: mailbox.tenantId,
            mailboxId: mailbox.id,
            threadId: thread.id,
            providerMessageId,
            direction: 'INBOUND',
            deliveryStatus: 'QUEUED',
            fromEmail: params.fromEmail,
            toEmails: [mailbox.email],
            subject: params.subject,
            textBody: params.textBody,
            receivedAt: now,
            providerMetadata: { sandbox: true, synced: false, correlationId: params.idempotencyKey, associationCandidates: matches },
          },
        });
        return { threadId: thread.id, messageId: message.id, duplicate: false };
      });
      if (!created.duplicate && this.timeline) {
        const lead = match?.type === 'LEAD'
          ? await this.prisma.lead.findFirst({ where: { id: match.id, tenantId: params.tenantId }, select: { id: true, companyId: true, contactId: true } })
          : null;
        const contact = match?.type === 'CONTACT'
          ? await this.prisma.contact.findFirst({ where: { id: match.id, tenantId: params.tenantId }, select: { id: true, companyId: true } })
          : null;
        await this.timeline.record({ tenantId: params.tenantId, sourceType: 'EMAIL', sourceId: created.messageId, eventType: 'email_inbound', occurredAt: now, actorUserId: params.userId,
          channel: 'EMAIL', contactId: contact?.id ?? lead?.contactId ?? null, companyId: lead?.companyId ?? contact?.companyId ?? null,
          leadId: lead?.id ?? null, metadata: { threadId: created.threadId, mailboxId: mailbox.id, direction: 'INBOUND' } });
      }
      return created;
    } catch (error) {
      if ((error as { code?: string })?.code === 'P2002') {
        const raced = await this.prisma.emailMessage.findFirst({ where: { mailboxId: mailbox.id, providerMessageId }, select: { id: true, threadId: true } });
        if (raced) return { threadId: raced.threadId, messageId: raced.id, duplicate: true };
      }
      throw error;
    }
  }

  async listThreads(params: { tenantId: string; userId: string; mailboxId: string }) {
    const mailbox = await this.prisma.emailMailbox.findFirst({ where: { id: params.mailboxId, tenantId: params.tenantId, userId: params.userId }, select: { id: true } });
    if (!mailbox) throw new Error('Mailbox not found');
    return this.prisma.emailThread.findMany({
      where: { tenantId: params.tenantId, mailboxId: mailbox.id },
      include: { messages: { orderBy: { createdAt: 'desc' }, take: 1 }, contact: { select: { id: true, name: true } }, lead: { select: { id: true, name: true } }, deal: { select: { id: true, title: true } } },
      orderBy: { lastMessageAt: 'desc' }, take: 100,
    });
  }

  async listThreadsForLead(params: { tenantId: string; userId: string; leadId: string }) {
    const lead = await (this.prisma as any).lead.findFirst({ where: { id: params.leadId, tenantId: params.tenantId }, select: { id: true } });
    if (!lead) throw new Error('Lead not found in tenant');
    return (this.prisma as any).emailThread.findMany({
      where: { tenantId: params.tenantId, leadId: lead.id, mailbox: { tenantId: params.tenantId, userId: params.userId } },
      include: {
        mailbox: { select: { email: true, provider: true } },
        messages: { orderBy: { createdAt: 'desc' }, take: 1 },
      },
      orderBy: { lastMessageAt: 'desc' },
      take: 100,
    });
  }

  async associateThread(params: { tenantId: string; userId: string; mailboxId: string; threadId: string; contactId?: string | null; leadId?: string | null; dealId?: string | null }): Promise<void> {
    const mailbox = await this.prisma.emailMailbox.findFirst({ where: { id: params.mailboxId, tenantId: params.tenantId, userId: params.userId }, select: { id: true } });
    const thread = await this.prisma.emailThread.findFirst({ where: { id: params.threadId, mailboxId: params.mailboxId, tenantId: params.tenantId }, select: { id: true } });
    if (!mailbox || !thread) throw new Error('Thread not found in this mailbox');
    for (const [model, id] of [['contact', params.contactId], ['lead', params.leadId], ['deal', params.dealId]] as const) {
      if (id && !await (this.prisma as any)[model].findFirst({ where: { id, tenantId: params.tenantId }, select: { id: true } })) throw new Error(`${model} not found in tenant`);
    }
    await this.prisma.emailThread.update({ where: { id: thread.id }, data: { contactId: params.contactId ?? null, leadId: params.leadId ?? null, dealId: params.dealId ?? null, associationStatus: params.contactId || params.leadId || params.dealId ? 'LINKED' : 'UNLINKED' } });
  }

  private async syncGmail(mailbox: any, token: string): Promise<number> {
    let cursor = mailbox.syncCursor as string | null;
    const headers = { Authorization: `Bearer ${token}` };
    let ids: Array<{ id: string }> = [];
    if (cursor) {
      const startHistoryId = cursor;
      let newestHistoryId = cursor;
      let pageToken: string | undefined;
      do {
        const query = new URLSearchParams({ startHistoryId, historyTypes: 'messageAdded' });
        if (pageToken) query.set('pageToken', pageToken);
        const response = await fetch(`https://gmail.googleapis.com/gmail/v1/users/me/history?${query.toString()}`, { headers });
        if (response.status === 404) { cursor = null; ids = []; break; }
        const history = await response.json() as { history?: Array<{ messagesAdded?: Array<{ message: { id: string } }> }>; historyId?: string; error?: { message?: string } };
        if (!response.ok) throw new Error(history.error?.message || 'Gmail history sync failed');
        ids = (history.history ?? []).flatMap((item) => item.messagesAdded ?? []).map((item) => item.message);
        if (history.historyId) newestHistoryId = history.historyId;
        pageToken = (history as any).nextPageToken;
      } while (pageToken);
      if (cursor) cursor = newestHistoryId;
    }
    if (!cursor) {
      const profileResponse = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/profile', { headers });
      const profile = await profileResponse.json() as { historyId?: string };
      if (!profileResponse.ok) throw new Error('Gmail profile sync failed');
      cursor = profile.historyId ?? null;
      let pageToken: string | undefined;
      do {
        const query = new URLSearchParams({ maxResults: '100', q: 'newer_than:30d' });
        if (pageToken) query.set('pageToken', pageToken);
        const response = await fetch(`https://gmail.googleapis.com/gmail/v1/users/me/messages?${query.toString()}`, { headers });
        const list = await response.json() as { messages?: Array<{ id: string }>; nextPageToken?: string; error?: { message?: string } };
        if (!response.ok) throw new Error(list.error?.message || 'Gmail initial sync failed');
        ids.push(...(list.messages ?? []));
        pageToken = list.nextPageToken;
      } while (pageToken);
    }
    const uniqueIds = [...new Map(ids.filter((item) => item.id).map((item) => [item.id, item])).values()];
    for (const { id } of uniqueIds) {
      const response = await fetch(`https://gmail.googleapis.com/gmail/v1/users/me/messages/${encodeURIComponent(id)}?format=full`, { headers });
      if (response.status === 404) continue;
      const message = await response.json() as any;
      if (!response.ok) throw new Error('Gmail message fetch failed');
      const headersList = message.payload?.headers ?? [];
      const header = (name: string) => headersList.find((item: any) => item.name?.toLowerCase() === name.toLowerCase())?.value ?? '';
      const body = this.decodeGmailBody(message.payload);
      await this.persistSyncedMessage({ mailbox, providerMessageId: message.id, externalThreadId: message.threadId, fromEmail: this.extractEmail(header('From')), toEmails: header('To').split(',').map((value: string) => this.extractEmail(value)).filter(Boolean), subject: header('Subject'), textBody: body, sentAt: new Date(Number(message.internalDate || Date.now())), direction: this.extractEmail(header('From')).toLowerCase() === mailbox.email.toLowerCase() ? 'OUTBOUND' : 'INBOUND', correlationId: header('X-FlowForge-Request-Id') || undefined });
    }
    if (cursor) await this.prisma.emailMailbox.update({ where: { id: mailbox.id }, data: { syncCursor: cursor } });
    return uniqueIds.length;
  }

  private async syncMicrosoft(mailbox: any, token: string): Promise<number> {
    const headers = { Authorization: `Bearer ${token}` };
    let savedCursors: Record<string, string> = {};
    try { savedCursors = mailbox.syncCursor ? JSON.parse(mailbox.syncCursor) as Record<string, string> : {}; } catch { savedCursors = {}; }
    let imported = 0;
    const fields = 'id,conversationId,from,toRecipients,subject,body,receivedDateTime,sentDateTime,isDraft,internetMessageHeaders';
    for (const folder of ['inbox', 'sentitems']) {
      const initialUrl = `https://graph.microsoft.com/v1.0/me/mailFolders/${folder}/messages/delta?$select=${fields}`;
      let url = savedCursors[folder] || initialUrl;
      let resetExpiredCursor = false;
      let deltaLink: string | null = null;
      while (url) {
        const response = await fetch(url, { headers });
        const data = await response.json() as any;
        if (!response.ok) {
          if (response.status === 410 && !resetExpiredCursor) {
            resetExpiredCursor = true;
            url = initialUrl;
            delete savedCursors[folder];
            continue;
          }
          throw new Error(data?.error?.message || 'Microsoft Graph delta sync failed');
        }
        for (const message of data.value ?? []) {
          if (message['@removed'] || message.isDraft) continue;
          const fromEmail = message.from?.emailAddress?.address ?? '';
          const toEmails = (message.toRecipients ?? []).map((item: any) => item.emailAddress?.address).filter(Boolean);
          const requestId = (message.internetMessageHeaders ?? []).find((item: any) => item.name?.toLowerCase() === 'x-flowforge-request-id')?.value;
          await this.persistSyncedMessage({ mailbox, providerMessageId: message.id, externalThreadId: message.conversationId || message.id, fromEmail, toEmails, subject: message.subject ?? '', textBody: message.body?.contentType === 'html' ? this.stripHtml(message.body.content ?? '') : (message.body?.content ?? ''), sentAt: new Date(message.sentDateTime || message.receivedDateTime || Date.now()), direction: folder === 'sentitems' ? 'OUTBOUND' : 'INBOUND', correlationId: requestId });
          imported += 1;
        }
        url = data['@odata.nextLink'] ?? '';
        deltaLink = data['@odata.deltaLink'] ?? deltaLink;
      }
      if (deltaLink) savedCursors[folder] = deltaLink;
    }
    if (Object.keys(savedCursors).length) await this.prisma.emailMailbox.update({ where: { id: mailbox.id }, data: { syncCursor: JSON.stringify(savedCursors) } });
    return imported;
  }

  private async persistSyncedMessage(params: { mailbox: any; providerMessageId: string; externalThreadId: string; fromEmail: string; toEmails: string[]; subject: string; textBody: string; sentAt: Date; direction: 'INBOUND' | 'OUTBOUND'; correlationId?: string }): Promise<void> {
    const addresses = [...new Set([params.fromEmail, ...params.toEmails].map((value) => value.toLowerCase()).filter((value) => value && value !== params.mailbox.email.toLowerCase()))];
    const contacts = addresses.length ? await (this.prisma as any).contact.findMany({ where: { tenantId: params.mailbox.tenantId, email: { in: addresses, mode: 'insensitive' } }, select: { id: true } }) : [];
    const leads = addresses.length ? await (this.prisma as any).lead.findMany({ where: { tenantId: params.mailbox.tenantId, OR: [{ email: { in: addresses, mode: 'insensitive' } }, ...(contacts.length ? [{ contactId: { in: contacts.map((item: any) => item.id) } }] : [])] }, select: { id: true, contactId: true } }) : [];
    const contactId = contacts.length === 1 ? contacts[0].id : null;
    const leadId = leads.length === 1 ? leads[0].id : null;
    const linkedContactId = contactId || (leadId ? leads[0].contactId : null);
    const dealLinks = [
      ...(linkedContactId ? [{ contactId: linkedContactId }] : []),
      ...(leadId ? [{ leadId }] : []),
    ];
    const deals = dealLinks.length ? await (this.prisma as any).deal.findMany({ where: { tenantId: params.mailbox.tenantId, status: { notIn: ['WON', 'LOST'] }, OR: dealLinks }, select: { id: true }, take: 3 }) : [];
    const dealId = deals.length === 1 ? deals[0].id : null;
    const ambiguous = contacts.length > 1 || leads.length > 1 || deals.length > 1;
    const association = {
      ...(linkedContactId ? { contactId: linkedContactId } : {}),
      ...(leadId ? { leadId } : {}),
      ...(dealId ? { dealId } : {}),
      ...((linkedContactId || leadId || dealId || ambiguous) ? { associationStatus: ambiguous ? 'NEEDS_REVIEW' : 'LINKED' } : {}),
      participants: { addresses, candidateContactIds: contacts.map((item: any) => item.id), candidateLeadIds: leads.map((item: any) => item.id), candidateDealIds: deals.map((item: any) => item.id) },
    };
    const priorThread = this.prisma.emailThread.findFirst
      ? await this.prisma.emailThread.findFirst({ where: { mailboxId: params.mailbox.id, externalThreadId: params.externalThreadId } })
      : null;
    const resolvedAssociation = priorThread?.associationStatus === 'LINKED'
      ? { contactId: priorThread.contactId, leadId: priorThread.leadId, dealId: priorThread.dealId, associationStatus: 'LINKED', participants: association.participants }
      : association;
    const pending = params.correlationId ? await this.prisma.emailMessage.findFirst({ where: { mailboxId: params.mailbox.id, providerMessageId: `flowforge:${params.correlationId}` }, select: { id: true } }) : null;
    let thread: any;
    if (pending) {
      const existingThread = priorThread;
      thread = existingThread ?? await this.prisma.emailThread.update({ where: { id: (await this.prisma.emailMessage.findUnique({ where: { id: pending.id }, select: { threadId: true } }))!.threadId }, data: { externalThreadId: params.externalThreadId, subject: params.subject, lastMessageAt: params.sentAt, ...resolvedAssociation } });
    } else {
      thread = await this.prisma.emailThread.upsert({
        where: { mailboxId_externalThreadId: { mailboxId: params.mailbox.id, externalThreadId: params.externalThreadId } },
        create: { tenantId: params.mailbox.tenantId, mailboxId: params.mailbox.id, externalThreadId: params.externalThreadId, subject: params.subject, lastMessageAt: params.sentAt, ...resolvedAssociation },
        update: { subject: params.subject || undefined, lastMessageAt: params.sentAt, ...resolvedAssociation },
      });
    }
    if (pending) {
      await this.prisma.emailMessage.update({ where: { id: pending.id }, data: { providerMessageId: params.providerMessageId, threadId: thread.id, deliveryStatus: 'SENT', sentAt: params.sentAt } });
      return;
    }
    await this.prisma.emailMessage.upsert({
      where: { mailboxId_providerMessageId: { mailboxId: params.mailbox.id, providerMessageId: params.providerMessageId } },
      create: { tenantId: params.mailbox.tenantId, mailboxId: params.mailbox.id, threadId: thread.id, providerMessageId: params.providerMessageId, direction: params.direction, deliveryStatus: params.direction === 'INBOUND' ? 'RECEIVED' : 'SENT', fromEmail: params.fromEmail, toEmails: params.toEmails, subject: params.subject, textBody: params.textBody, sentAt: params.direction === 'OUTBOUND' ? params.sentAt : null, receivedAt: params.direction === 'INBOUND' ? params.sentAt : null },
      update: { deliveryStatus: params.direction === 'INBOUND' ? 'RECEIVED' : 'SENT', sentAt: params.direction === 'OUTBOUND' ? params.sentAt : undefined, receivedAt: params.direction === 'INBOUND' ? params.sentAt : undefined },
    });
    if (params.direction === 'INBOUND') {
      const isOptOut = /\b(unsubscribe|stop|opt[ -]?out|parar|remover)\b/i.test(params.textBody);
      if (isOptOut) {
        const suppression = (this.prisma as any).emailRecipientSuppression;
        await suppression?.upsert({
          where: { tenantId_normalizedEmail: { tenantId: params.mailbox.tenantId, normalizedEmail: this.normalizeEmail(params.fromEmail) } },
          create: { tenantId: params.mailbox.tenantId, normalizedEmail: this.normalizeEmail(params.fromEmail), reason: 'OPT_OUT', sourceMessageId: params.providerMessageId },
          update: { reason: 'OPT_OUT', sourceMessageId: params.providerMessageId, suppressedAt: new Date() },
        });
      }
      if (!isOptOut) {
        await (this.prisma as any).nextAction.upsert({
          where: { tenantId_sourceKey: { tenantId: params.mailbox.tenantId, sourceKey: `email-reply:${thread.id}` } },
          create: { tenantId: params.mailbox.tenantId, sourceKey: `email-reply:${thread.id}`, sourceType: 'EMAIL_REPLY', sourceId: thread.id, threadId: thread.id, leadId: thread.leadId, dealId: thread.dealId, contactId: thread.contactId, assigneeId: params.mailbox.userId, title: 'Responder ao e-mail recebido', description: params.subject || 'A conversa de e-mail recebeu uma resposta.', priority: 95, priorityReason: { reason: 'email_reply_received' }, dueAt: new Date() },
          update: { status: 'OPEN', dueAt: new Date(), completedAt: null, assigneeId: params.mailbox.userId, priority: 95 },
        });
        eventBus.emit('nextAction.updated', { eventType: 'nextAction.updated', tenantId: params.mailbox.tenantId, threadId: thread.id, sourceKey: `email-reply:${thread.id}` });
      }
      await this.cancelRelatedSequences(params.mailbox.tenantId, thread, isOptOut ? 'OPT_OUT' : 'REPLY_RECEIVED');
    }
  }

  private extractEmail(value: string): string {
    return value.match(/<([^>]+)>/)?.[1]?.trim() || value.trim();
  }

  private normalizeEmail(value: string): string {
    return this.extractEmail(value).trim().toLowerCase();
  }

  private async assertRecipientNotSuppressed(tenantId: string, email: string): Promise<void> {
    const suppressionModel = (this.prisma as any).emailRecipientSuppression;
    if (!suppressionModel?.findUnique) return;
    const suppression = await suppressionModel.findUnique({
      where: { tenantId_normalizedEmail: { tenantId, normalizedEmail: this.normalizeEmail(email) } },
      select: { id: true },
    });
    if (suppression) throw new EmailRecipientSuppressedError();
  }

  private decodeGmailBody(payload: any): string {
    if (!payload) return '';
    if (payload.mimeType === 'text/plain' && payload.body?.data) return Buffer.from(payload.body.data, 'base64url').toString('utf8');
    for (const part of payload.parts ?? []) {
      const result = this.decodeGmailBody(part);
      if (result) return result;
    }
    return '';
  }

  private stripHtml(value: string): string {
    return value.replace(/<style[\s\S]*?<\/style>/gi, ' ').replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
  }

  private async cancelRelatedSequences(tenantId: string, thread: any, reason: string): Promise<void> {
    const links = [
      ...(thread.id ? [{ threadId: thread.id }] : []),
      ...(thread.leadId ? [{ leadId: thread.leadId }] : []),
      ...(thread.dealId ? [{ dealId: thread.dealId }] : []),
    ];
    if (!links.length) return;
    await this.cancelSequenceRuns({ tenantId, reason, filter: { OR: links } });
  }

  private async cancelSequenceRuns(params: { tenantId: string; reason: string; filter: Record<string, unknown> }): Promise<void> {
    await this.prisma.$transaction(async (transaction) => {
      const where: Prisma.SalesSequenceExecutionWhereInput = { tenantId: params.tenantId, status: { in: ['QUEUED', 'RUNNING', 'PAUSED'] }, ...params.filter };
      const runs = await transaction.salesSequenceExecution.findMany({ where, select: { id: true, temporalWorkflowId: true } });
      if (!runs.length) return;
      await transaction.salesSequenceExecution.updateMany({
        where: { id: { in: runs.map((run) => run.id) }, status: { in: ['QUEUED', 'RUNNING', 'PAUSED'] } },
        data: { status: 'CANCELLED', stopReason: params.reason, completedAt: new Date() },
      });
      for (const run of runs) {
        if (!run.temporalWorkflowId) continue;
        const idempotencyKey = `${params.tenantId}:${run.id}:${params.reason}:cancel`;
        await transaction.temporalCommand.upsert({
          where: { idempotencyKey },
          create: { tenantId: params.tenantId, workflowId: run.temporalWorkflowId, commandType: 'SIGNAL', signalName: 'cancelSalesSequence', payload: { args: [] }, idempotencyKey },
          update: {},
        });
      }
    });
  }

  async disconnect(params: { tenantId: string; userId: string; mailboxId: string }): Promise<void> {
    const mailbox = await this.prisma.emailMailbox.findFirst({ where: { id: params.mailboxId, tenantId: params.tenantId, userId: params.userId } });
    if (!mailbox) throw new Error('Mailbox not found');
    if (mailbox.accessToken) {
      const revokeUrl = mailbox.provider === 'GOOGLE' ? 'https://oauth2.googleapis.com/revoke' : null;
      if (revokeUrl) await fetch(revokeUrl, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ token: mailbox.accessToken }) }).catch(() => undefined);
    }
    await this.prisma.$transaction(async (transaction) => {
      await transaction.emailMailbox.update({
        where: { id: mailbox.id },
        data: { accessToken: '', refreshToken: null, syncStatus: 'PAUSED', disconnectedAt: new Date() },
      });
      const where: Prisma.SalesSequenceExecutionWhereInput = { tenantId: params.tenantId, mailboxId: mailbox.id, status: { in: ['QUEUED', 'RUNNING', 'PAUSED'] } };
      const runs = await transaction.salesSequenceExecution.findMany({ where, select: { id: true, temporalWorkflowId: true } });
      if (!runs.length) return;
      await transaction.salesSequenceExecution.updateMany({
        where: { id: { in: runs.map((run) => run.id) }, status: { in: ['QUEUED', 'RUNNING', 'PAUSED'] } },
        data: { status: 'CANCELLED', stopReason: 'MAILBOX_DISCONNECTED', completedAt: new Date() },
      });
      for (const run of runs) {
        if (!run.temporalWorkflowId) continue;
        const idempotencyKey = `${params.tenantId}:${run.id}:MAILBOX_DISCONNECTED:cancel`;
        await transaction.temporalCommand.upsert({
          where: { idempotencyKey },
          create: { tenantId: params.tenantId, workflowId: run.temporalWorkflowId, commandType: 'SIGNAL', signalName: 'cancelSalesSequence', payload: { args: [] }, idempotencyKey },
          update: {},
        });
      }
    });
  }
}
