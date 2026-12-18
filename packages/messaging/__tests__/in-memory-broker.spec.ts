import { InMemoryBroker } from '../src/in-memory-broker';
import type { Message, MessageBroker } from '../src/message-broker';

describe('InMemoryBroker', () => {
  let broker: MessageBroker;

  // The broker dispatches handlers via an unawaited microtask chain:
  //   void Promise.resolve().then(() => handler(message))
  // If a handler throws, the rejected promise is deliberately unhandled.
  // A global listener prevents that from crashing the Jest worker.
  const noop = () => {};
  beforeAll(() => process.prependListener('unhandledRejection', noop));
  afterAll(() => process.off('unhandledRejection', noop));

  beforeEach(() => {
    broker = new InMemoryBroker();
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  describe('publish and subscribe', () => {
    it('should publish and subscribe to messages', async () => {
      const handler = jest.fn();

      broker.subscribe('test.topic', handler);
      await broker.publish('test.topic', { hello: 'world' });

      expect(handler).toHaveBeenCalledTimes(1);
      expect(handler.mock.calls[0][0].payload).toEqual({ hello: 'world' });
    });

    it('should not deliver messages to different topics', async () => {
      const handler = jest.fn();

      broker.subscribe('topic.a', handler);
      await broker.publish('topic.b', { data: 1 });

      expect(handler).not.toHaveBeenCalled();
    });

    it('should deliver message id, topic, and payload correctly', async () => {
      const handler = jest.fn();
      broker.subscribe('orders', handler);
      await broker.publish('orders', { orderId: 42 });

      const message = handler.mock.calls[0][0] as Message;
      expect(message.id).toEqual(expect.any(String));
      expect(message.id.length).toBeGreaterThan(0);
      expect(message.topic).toBe('orders');
      expect(message.payload).toEqual({ orderId: 42 });
      expect(message.attempts).toBe(1);
    });

    it('should set metadata timestamp', async () => {
      const handler = jest.fn();
      const now = 1700000000000;
      jest.setSystemTime(now);

      broker.subscribe('test', handler);
      await broker.publish('test', 'payload');

      const message = handler.mock.calls[0][0] as Message;
      expect(message.metadata.timestamp).toBe(now);
    });

    it('should forward publish options to message metadata', async () => {
      const handler = jest.fn();

      broker.subscribe('test', handler);
      await broker.publish('test', { key: 'value' }, {
        correlationId: 'corr-123',
        tenantId: 'tenant-456',
        headers: { 'x-custom': 'header-value' },
      });

      const msg = handler.mock.calls[0][0] as Message;
      expect(msg.metadata.correlationId).toBe('corr-123');
      expect(msg.metadata.tenantId).toBe('tenant-456');
      expect(msg.metadata.headers).toEqual({ 'x-custom': 'header-value' });
    });

    it('should default headers to empty object', async () => {
      const handler = jest.fn();

      broker.subscribe('test', handler);
      await broker.publish('test', 'data');

      const msg = handler.mock.calls[0][0] as Message;
      expect(msg.metadata.headers).toEqual({});
    });
  });

  describe('multiple subscribers', () => {
    it('should deliver to multiple subscribers on same topic', async () => {
      const handler1 = jest.fn();
      const handler2 = jest.fn();

      broker.subscribe('events', handler1);
      broker.subscribe('events', handler2);
      await broker.publish('events', { type: 'click' });

      expect(handler1).toHaveBeenCalledTimes(1);
      expect(handler2).toHaveBeenCalledTimes(1);
    });

    it('should deliver same message to all subscribers', async () => {
      const handler1 = jest.fn();
      const handler2 = jest.fn();

      broker.subscribe('events', handler1);
      broker.subscribe('events', handler2);
      await broker.publish('events', { type: 'click' });

      const msg1 = handler1.mock.calls[0][0] as Message;
      const msg2 = handler2.mock.calls[0][0] as Message;
      expect(msg1.id).toBe(msg2.id);
      expect(msg1.payload).toEqual(msg2.payload);
    });

    it('should not interfere across independent topics', async () => {
      const handlerA = jest.fn();
      const handlerB = jest.fn();

      broker.subscribe('topic.a', handlerA);
      broker.subscribe('topic.b', handlerB);
      await broker.publish('topic.a', 'data-a');

      expect(handlerA).toHaveBeenCalledTimes(1);
      expect(handlerB).not.toHaveBeenCalled();
    });
  });

  describe('unsubscribe', () => {
    it('should handle unsubscribe correctly', () => {
      const handler = jest.fn();
      const unsubscribe = broker.subscribe('test', handler);

      unsubscribe();

      // Calling unsubscribe twice should be a no-op on the second call
      expect(() => {
        unsubscribe();
      }).not.toThrow();
    });

    it('should not deliver after unsubscribe', async () => {
      const handler = jest.fn();
      const unsubscribe = broker.subscribe('test', handler);

      unsubscribe();
      await broker.publish('test', 'data');

      expect(handler).not.toHaveBeenCalled();
    });

    it('should unsubscribe only the targeted subscriber', async () => {
      const handler1 = jest.fn();
      const handler2 = jest.fn();
      const handler3 = jest.fn();

      broker.subscribe('events', handler1);
      const unsub = broker.subscribe('events', handler2);
      broker.subscribe('events', handler3);

      unsub();
      await broker.publish('events', 'data');

      expect(handler1).toHaveBeenCalledTimes(1);
      expect(handler2).not.toHaveBeenCalled();
      expect(handler3).toHaveBeenCalledTimes(1);
    });
  });

  describe('errors', () => {
    it('should handle errors in handler gracefully (not throw on publish)', async () => {
      const handler = jest.fn(async () => {
        throw new Error('handler failed');
      });

      broker.subscribe('test', handler);

      // Should not throw — the error is swallowed by the async dispatch
      await expect(broker.publish('test', 'data')).resolves.toBeUndefined();
      expect(handler).toHaveBeenCalledTimes(1);
    });

    it('should not block other subscribers when one throws', async () => {
      const badHandler = jest.fn(async () => {
        throw new Error('fail');
      });
      const goodHandler = jest.fn();

      broker.subscribe('test', badHandler);
      broker.subscribe('test', goodHandler);

      await broker.publish('test', 'data');

      expect(badHandler).toHaveBeenCalledTimes(1);
      expect(goodHandler).toHaveBeenCalledTimes(1);
    });
  });

  describe('message broker contract', () => {
    it('should implement publish method', () => {
      expect(typeof broker.publish).toBe('function');
    });

    it('should implement subscribe method', () => {
      expect(typeof broker.subscribe).toBe('function');
    });

    it('should return a function from subscribe', () => {
      const result = broker.subscribe('test', jest.fn());
      expect(typeof result).toBe('function');
    });

    it('should support generic payload type on publish and subscribe', async () => {
      interface CustomPayload {
        name: string;
        count: number;
      }

      const handler = jest.fn();

      broker.subscribe<CustomPayload>('typed', handler as any);
      await broker.publish<CustomPayload>('typed', { name: 'test', count: 10 });

      expect(handler).toHaveBeenCalledTimes(1);
      const msg = handler.mock.calls[0][0] as Message<CustomPayload>;
      expect(msg.payload.name).toBe('test');
      expect(msg.payload.count).toBe(10);
    });
  });
});
