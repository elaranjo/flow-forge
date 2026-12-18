export interface MailboxSendInput {
  mailbox: { email: string };
  accessToken: string;
  to: string;
  subject: string;
  textBody: string;
  correlationId: string;
}

export interface MailboxSendResult {
  externalMessageId?: string;
  externalThreadId?: string;
}

export interface MailboxSyncInput<TMailbox> {
  mailbox: TMailbox;
  accessToken: string;
  syncGoogle: (mailbox: TMailbox, token: string) => Promise<number>;
  syncMicrosoft: (mailbox: TMailbox, token: string) => Promise<number>;
  syncLocal: (mailbox: TMailbox) => Promise<number>;
}

export interface EmailMailboxAdapter<TMailbox = unknown> {
  readonly provider: 'GOOGLE' | 'MICROSOFT' | 'LOCAL';
  send(input: MailboxSendInput): Promise<MailboxSendResult>;
  sync(input: MailboxSyncInput<TMailbox>): Promise<number>;
}

/** The provider returned a response that conclusively rejected the send request. */
export class EmailProviderRejectedError extends Error {
  constructor(provider: 'GOOGLE' | 'MICROSOFT', readonly status: number) {
    super(`${provider} rejected the send request (HTTP ${status})`);
    this.name = 'EmailProviderRejectedError';
  }
}

/** The request may have reached the provider, but no conclusive result was received. */
export class EmailProviderOutcomeUnknownError extends Error {
  constructor(provider: 'GOOGLE' | 'MICROSOFT', message = 'the provider response was inconclusive') {
    super(`${provider} send outcome is unknown: ${message}`);
    this.name = 'EmailProviderOutcomeUnknownError';
  }
}

function assertProviderAccepted(provider: 'GOOGLE' | 'MICROSOFT', response: Response): void {
  if (response.ok) return;

  // A timeout or server error can happen after the provider accepted the message.
  // Keep these outcomes uncertain so a retry cannot create a duplicate send.
  if (response.status === 408 || response.status >= 500) {
    throw new EmailProviderOutcomeUnknownError(provider, `HTTP ${response.status}`);
  }

  throw new EmailProviderRejectedError(provider, response.status);
}

export class GoogleMailboxAdapter<TMailbox = unknown> implements EmailMailboxAdapter<TMailbox> {
  readonly provider = 'GOOGLE' as const;

  async send(input: MailboxSendInput): Promise<MailboxSendResult> {
    const rawMime = [`From: ${input.mailbox.email}`, `To: ${input.to}`, `Subject: ${input.subject.replace(/[\r\n]/g, ' ')}`, 'MIME-Version: 1.0', 'Content-Type: text/plain; charset=UTF-8', 'X-FlowForge-Request-Id: ' + input.correlationId, '', input.textBody].join('\r\n');
    const response = await fetch('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', {
      method: 'POST',
      headers: { Authorization: `Bearer ${input.accessToken}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ raw: Buffer.from(rawMime).toString('base64url') }),
    });
    assertProviderAccepted(this.provider, response);
    let result: { id?: string; threadId?: string };
    try {
      result = await response.json() as { id?: string; threadId?: string };
    } catch {
      throw new EmailProviderOutcomeUnknownError(this.provider, 'Gmail returned an unreadable success response');
    }
    if (!result.id || !result.threadId) {
      throw new EmailProviderOutcomeUnknownError(this.provider, 'Gmail did not return message and thread identifiers');
    }
    return { externalMessageId: result.id, externalThreadId: result.threadId };
  }

  sync(input: MailboxSyncInput<TMailbox>): Promise<number> {
    return input.syncGoogle(input.mailbox, input.accessToken);
  }
}

export class MicrosoftMailboxAdapter<TMailbox = unknown> implements EmailMailboxAdapter<TMailbox> {
  readonly provider = 'MICROSOFT' as const;

  async send(input: MailboxSendInput): Promise<MailboxSendResult> {
    const response = await fetch('https://graph.microsoft.com/v1.0/me/sendMail', {
      method: 'POST',
      headers: { Authorization: `Bearer ${input.accessToken}`, 'Content-Type': 'application/json', 'client-request-id': input.correlationId },
      body: JSON.stringify({ message: { subject: input.subject, body: { contentType: 'Text', content: input.textBody }, toRecipients: [{ emailAddress: { address: input.to } }], internetMessageHeaders: [{ name: 'x-flowforge-request-id', value: input.correlationId }] }, saveToSentItems: true }),
    });
    assertProviderAccepted(this.provider, response);
    return {};
  }

  sync(input: MailboxSyncInput<TMailbox>): Promise<number> {
    return input.syncMicrosoft(input.mailbox, input.accessToken);
  }
}

export class LocalMailboxAdapter<TMailbox = unknown> implements EmailMailboxAdapter<TMailbox> {
  readonly provider = 'LOCAL' as const;

  async send(_input: MailboxSendInput): Promise<MailboxSendResult> {
    return {};
  }

  sync(input: MailboxSyncInput<TMailbox>): Promise<number> {
    return input.syncLocal(input.mailbox);
  }
}

export class EmailMailboxAdapterRegistry<TMailbox = unknown> {
  private readonly adapters: Record<'GOOGLE' | 'MICROSOFT' | 'LOCAL', EmailMailboxAdapter<TMailbox>>;

  constructor(adapters?: EmailMailboxAdapter<TMailbox>[]) {
    const configured = adapters ?? [new GoogleMailboxAdapter<TMailbox>(), new MicrosoftMailboxAdapter<TMailbox>(), new LocalMailboxAdapter<TMailbox>()];
    this.adapters = Object.fromEntries(configured.map((adapter) => [adapter.provider, adapter])) as typeof this.adapters;
  }

  get(provider: 'GOOGLE' | 'MICROSOFT' | 'LOCAL'): EmailMailboxAdapter<TMailbox> {
    const adapter = this.adapters[provider];
    if (!adapter) throw new Error(`No email adapter registered for ${provider}`);
    return adapter;
  }
}
