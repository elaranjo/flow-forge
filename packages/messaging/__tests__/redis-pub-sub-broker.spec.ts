import { RedisPubSubBroker } from '../src/redis-pub-sub-broker';

// Mock ioredis so the broker can be tested without a live Redis server.
// The broker uses two connections: `pub` (publish) and `sub` (subscribe).
// We capture the two instances and simulate the pub/sub round-trip.
const mockInstances: any[] = [];

jest.mock('ioredis', () => {
  return jest.fn().mockImplementation(() => {
    const instance: any = {
      status: 'wait',
      _listeners: new Map<string, Array<(channel: string, message: string) => void>>(),
      connect: jest.fn(async () => {
        instance.status = 'ready';
      }),
      publish: jest.fn(async (channel: string, message: string) => {
        // Simulate delivery to all subscribed instances on the same channel.
        for (const other of mockInstances) {
          if (other === instance) continue;
          other.emit(channel, message);
        }
        return 1;
      }),
      subscribe: jest.fn(async (...channels: string[]) => {
        for (const channel of channels) {
          if (!instance._listeners.has(channel)) {
            instance._listeners.set(channel, []);
          }
        }
        return 1;
      }),
      unsubscribe: jest.fn(async () => 1),
      on: jest.fn((event: string, listener: (channel: string, message: string) => void) => {
        if (event === 'message') {
          const existing = instance._listeners.get('__message__') ?? [];
          existing.push(listener);
          instance._listeners.set('__message__', existing);
        }
        return instance;
      }),
      emit: jest.fn((channel: string, message: string) => {
        const listeners = instance._listeners.get('__message__') ?? [];
        for (const listener of listeners) {
          listener(channel, message);
        }
      }),
    };
    mockInstances.push(instance);
    return instance;
  });
});

describe('RedisPubSubBroker', () => {
  beforeEach(() => {
    mockInstances.length = 0;
  });

  it('should use separate pub and sub connections', () => {
    const broker = new RedisPubSubBroker('redis://localhost:6379');
    expect(mockInstances.length).toBe(2);
    void broker;
  });

  it('should deliver published messages to subscribers on the sub connection', async () => {
    const broker = new RedisPubSubBroker('redis://localhost:6379');
    const handler = jest.fn();

    broker.subscribe('message.created', handler);
    // Wait for the async subscribe to complete.
    await new Promise((resolve) => setTimeout(resolve, 10));

    await broker.publish('message.created', { tenantId: 't-1', ok: true });
    await new Promise((resolve) => setTimeout(resolve, 10));

    expect(handler).toHaveBeenCalledTimes(1);
    expect(handler.mock.calls[0][0]).toEqual({ tenantId: 't-1', ok: true });
  });

  it('should not deliver to different channels', async () => {
    const broker = new RedisPubSubBroker('redis://localhost:6379');
    const handler = jest.fn();

    broker.subscribe('message.created', handler);
    await new Promise((resolve) => setTimeout(resolve, 10));

    await broker.publish('conversation.status', { tenantId: 't-1' });
    await new Promise((resolve) => setTimeout(resolve, 10));

    expect(handler).not.toHaveBeenCalled();
  });

  it('should stop delivering after unsubscribe', async () => {
    const broker = new RedisPubSubBroker('redis://localhost:6379');
    const handler = jest.fn();

    const unsubscribe = broker.subscribe('message.created', handler);
    await new Promise((resolve) => setTimeout(resolve, 10));

    unsubscribe();
    await broker.publish('message.created', { tenantId: 't-1' });
    await new Promise((resolve) => setTimeout(resolve, 10));

    expect(handler).not.toHaveBeenCalled();
  });
});
