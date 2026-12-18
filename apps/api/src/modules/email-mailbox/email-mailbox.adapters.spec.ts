import { EmailMailboxAdapterRegistry } from './email-mailbox.adapters';

describe('email mailbox adapter contracts', () => {
  afterEach(() => jest.restoreAllMocks());

  it('sends through Gmail and returns the provider message and thread ids', async () => {
    const fetchMock = jest.spyOn(global, 'fetch').mockResolvedValue({
      ok: true,
      json: async () => ({ id: 'gmail-message', threadId: 'gmail-thread' }),
    } as Response);
    const adapter = new EmailMailboxAdapterRegistry().get('GOOGLE');
    await expect(adapter.send({ mailbox: { email: 'sender@example.test' }, accessToken: 'token', to: 'lead@example.test', subject: 'Hello', textBody: 'Body', correlationId: 'id-1' }))
      .resolves.toEqual({ externalMessageId: 'gmail-message', externalThreadId: 'gmail-thread' });
    expect(fetchMock).toHaveBeenCalledWith('https://gmail.googleapis.com/gmail/v1/users/me/messages/send', expect.any(Object));
  });

  it('sends through Microsoft Graph and preserves the idempotency correlation header', async () => {
    const fetchMock = jest.spyOn(global, 'fetch').mockResolvedValue({ ok: true } as Response);
    const adapter = new EmailMailboxAdapterRegistry().get('MICROSOFT');
    await adapter.send({ mailbox: { email: 'sender@example.test' }, accessToken: 'token', to: 'lead@example.test', subject: 'Hello', textBody: 'Body', correlationId: 'id-2' });
    expect(fetchMock).toHaveBeenCalledWith('https://graph.microsoft.com/v1.0/me/sendMail', expect.objectContaining({ headers: expect.objectContaining({ 'client-request-id': 'id-2' }) }));
  });

  it('classifies an explicit provider rejection as rejected', async () => {
    jest.spyOn(global, 'fetch').mockResolvedValue({ ok: false, status: 403 } as Response);
    const adapter = new EmailMailboxAdapterRegistry().get('MICROSOFT');

    await expect(adapter.send({ mailbox: { email: 'sender@example.test' }, accessToken: 'token', to: 'lead@example.test', subject: 'Hello', textBody: 'Body', correlationId: 'id-rejected' }))
      .rejects.toMatchObject({ name: 'EmailProviderRejectedError', status: 403 });
  });

  it('classifies a provider server error as uncertain because acceptance may have happened', async () => {
    jest.spyOn(global, 'fetch').mockResolvedValue({ ok: false, status: 503 } as Response);
    const adapter = new EmailMailboxAdapterRegistry().get('GOOGLE');

    await expect(adapter.send({ mailbox: { email: 'sender@example.test' }, accessToken: 'token', to: 'lead@example.test', subject: 'Hello', textBody: 'Body', correlationId: 'id-uncertain' }))
      .rejects.toMatchObject({ name: 'EmailProviderOutcomeUnknownError' });
  });

  it('classifies an unreadable Gmail success response as uncertain', async () => {
    jest.spyOn(global, 'fetch').mockResolvedValue({ ok: true, json: async () => { throw new Error('invalid json'); } } as unknown as Response);
    const adapter = new EmailMailboxAdapterRegistry().get('GOOGLE');

    await expect(adapter.send({ mailbox: { email: 'sender@example.test' }, accessToken: 'token', to: 'lead@example.test', subject: 'Hello', textBody: 'Body', correlationId: 'id-malformed' }))
      .rejects.toMatchObject({ name: 'EmailProviderOutcomeUnknownError' });
  });

  it('keeps local send offline and routes sync to the matching provider callback', async () => {
    const fetchMock = jest.spyOn(global, 'fetch');
    const registry = new EmailMailboxAdapterRegistry<{ id: string }>();
    const callbacks = {
      syncGoogle: jest.fn().mockResolvedValue(1),
      syncMicrosoft: jest.fn().mockResolvedValue(2),
      syncLocal: jest.fn().mockResolvedValue(3),
    };
    await registry.get('LOCAL').send({ mailbox: { email: 'local@example.test' }, accessToken: '', to: 'lead@example.test', subject: 'Hello', textBody: 'Body', correlationId: 'id-3' });
    await expect(registry.get('LOCAL').sync({ mailbox: { id: 'local' }, accessToken: '', ...callbacks })).resolves.toBe(3);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(callbacks.syncLocal).toHaveBeenCalledTimes(1);
    expect(callbacks.syncGoogle).not.toHaveBeenCalled();
    expect(callbacks.syncMicrosoft).not.toHaveBeenCalled();
  });
});
