import { TelegramConnector } from './telegram.connector';

describe('TelegramConnector', () => {
  const originalFetch = global.fetch;

  afterEach(() => {
    global.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  it('should call the Telegram API and return parsed data', async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      statusText: 'OK',
      json: async () => ({ ok: true, result: 'done' }),
    }) as any;

    const connector = new TelegramConnector('token-123');

    const result = await connector.callTelegramAPI('sendMessage', {
      chat_id: '1',
      text: 'oi',
    });

    expect(global.fetch).toHaveBeenCalledWith(
      'https://api.telegram.org/bottoken-123/sendMessage',
      expect.objectContaining({
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chat_id: '1', text: 'oi' }),
      }),
    );
    expect(result).toEqual({ ok: true, result: 'done' });
  });

  it('should log when Telegram API returns an error response', async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: false,
      status: 400,
      statusText: 'Bad Request',
      json: async () => ({ ok: false, description: 'invalid' }),
    }) as any;

    const connector = new TelegramConnector('token-123');
    const errorSpy = jest.spyOn((connector as any).logger, 'error').mockImplementation(() => {});

    const result = await connector.callTelegramAPI('sendMessage', {});

    expect(errorSpy).toHaveBeenCalledWith('[TelegramConnector] API error', {
      status: 400,
      statusText: 'Bad Request',
      data: { ok: false, description: 'invalid' },
    });
    expect(result).toEqual({ ok: false, description: 'invalid' });
  });

  it('should log and return null on network errors', async () => {
    global.fetch = jest.fn().mockRejectedValue(new Error('network down')) as any;

    const connector = new TelegramConnector('token-123');
    const errorSpy = jest.spyOn((connector as any).logger, 'error').mockImplementation(() => {});

    const result = await connector.callTelegramAPI('sendMessage', {});

    expect(errorSpy).toHaveBeenCalledWith('[TelegramConnector] Network error', expect.any(Error));
    expect(result).toBeNull();
  });

  it('should delegate sendMessage to callTelegramAPI', async () => {
    const connector = new TelegramConnector('token-123');
    const callSpy = jest.spyOn(connector, 'callTelegramAPI').mockResolvedValue({ ok: true });

    await connector.sendMessage('321', 'hello');

    expect(callSpy).toHaveBeenCalledWith('sendMessage', {
      chat_id: '321',
      text: 'hello',
    });
  });
});
