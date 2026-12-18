import { registerInboxSSE } from './inbox.sse.controller';
import { eventBus } from './event-bus';

describe('registerInboxSSE', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('should return 400 when tenantId is missing', () => {
    const app = { get: jest.fn() };

    registerInboxSSE(app, {});

    const handler = app.get.mock.calls[0][1];
    const req = { query: {} } as any;
    const res = {
      status: jest.fn().mockReturnThis(),
      send: jest.fn(),
    } as any;

    handler(req, res);

    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.send).toHaveBeenCalledWith('Missing tenantId');
  });

  it('should register SSE listeners and stream matching tenant events', () => {
    const app = { get: jest.fn() };
    const onSpy = jest.spyOn(eventBus, 'on');
    const offSpy = jest.spyOn(eventBus, 'off');

    const listeners: Array<{ eventName: string; listener: (event: any) => void }> = [];
    onSpy.mockImplementation((eventName: string, listener: (...args: any[]) => void) => {
      listeners.push({ eventName, listener: listener as (event: any) => void });
    });

    let closeHandler: (() => void) | null = null;

    const req = {
      query: { tenantId: 't-1' },
      on: jest.fn((event: string, cb: (() => void) | undefined) => {
        if (event === 'close' && cb) {
          closeHandler = cb;
        }
      }),
    } as any;

    const res = {
      setHeader: jest.fn(),
      flushHeaders: jest.fn(),
      write: jest.fn(),
      status: jest.fn().mockReturnThis(),
      send: jest.fn(),
    } as any;

    registerInboxSSE(app, {});

    const handler = app.get.mock.calls[0][1];
    handler(req, res);

    expect(res.setHeader).toHaveBeenCalledWith('Content-Type', 'text/event-stream');
    expect(res.setHeader).toHaveBeenCalledWith('Cache-Control', 'no-cache');
    expect(res.setHeader).toHaveBeenCalledWith('Connection', 'keep-alive');
    expect(res.flushHeaders).toHaveBeenCalled();

    expect(onSpy).toHaveBeenCalledWith('message.created', expect.any(Function));
    expect(onSpy).toHaveBeenCalledWith('message.delivery.updated', expect.any(Function));
    expect(onSpy).toHaveBeenCalledWith('conversation.status', expect.any(Function));

    listeners[0].listener({ tenantId: 't-1', payload: 'ok' });

    expect(res.write).toHaveBeenCalledWith('data: {"tenantId":"t-1","payload":"ok"}\n\n');

    res.write.mockClear();
    listeners[0].listener({ tenantId: 't-2', payload: 'skip' });

    expect(res.write).not.toHaveBeenCalled();

    expect(closeHandler).not.toBeNull();
    if (closeHandler !== null) {
      (closeHandler as () => void)();
    }

    expect(offSpy).toHaveBeenCalledWith('message.created', listeners[0].listener);
    expect(offSpy).toHaveBeenCalledWith('message.delivery.updated', listeners[1].listener);
    expect(offSpy).toHaveBeenCalledWith('conversation.status', listeners[2].listener);
  });
});
