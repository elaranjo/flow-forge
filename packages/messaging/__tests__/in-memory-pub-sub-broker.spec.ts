import { InMemoryPubSubBroker } from '../src/in-memory-pub-sub-broker';

const flushMicrotasks = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('InMemoryPubSubBroker', () => {
  let broker: InMemoryPubSubBroker;

  const noop = () => {};
  beforeAll(() => process.prependListener('unhandledRejection', noop));
  afterAll(() => process.off('unhandledRejection', noop));

  beforeEach(() => {
    broker = new InMemoryPubSubBroker();
  });

  describe('publish and subscribe', () => {
    it('should deliver published messages to subscribers', async () => {
      const handler = jest.fn();

      broker.subscribe('message.created', handler);
      await broker.publish('message.created', { tenantId: 't-1', ok: true });
      await flushMicrotasks();

      expect(handler).toHaveBeenCalledTimes(1);
      expect(handler.mock.calls[0][0]).toEqual({ tenantId: 't-1', ok: true });
    });

    it('should not deliver to different channels', async () => {
      const handler = jest.fn();

      broker.subscribe('message.created', handler);
      await broker.publish('conversation.status', { tenantId: 't-1' });
      await flushMicrotasks();

      expect(handler).not.toHaveBeenCalled();
    });

    it('should deliver to multiple subscribers on the same channel', async () => {
      const handler1 = jest.fn();
      const handler2 = jest.fn();

      broker.subscribe('message.created', handler1);
      broker.subscribe('message.created', handler2);
      await broker.publish('message.created', { n: 1 });
      await flushMicrotasks();

      expect(handler1).toHaveBeenCalledTimes(1);
      expect(handler2).toHaveBeenCalledTimes(1);
    });
  });

  describe('unsubscribe', () => {
    it('should stop delivering after unsubscribe', async () => {
      const handler = jest.fn();

      const unsubscribe = broker.subscribe('message.created', handler);
      unsubscribe();
      await broker.publish('message.created', { n: 1 });
      await flushMicrotasks();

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
      await broker.publish('events', { n: 1 });
      await flushMicrotasks();

      expect(handler1).toHaveBeenCalledTimes(1);
      expect(handler2).not.toHaveBeenCalled();
      expect(handler3).toHaveBeenCalledTimes(1);
    });

    it('should be a safe no-op when called twice', () => {
      const unsubscribe = broker.subscribe('test', jest.fn());

      expect(() => {
        unsubscribe();
        unsubscribe();
      }).not.toThrow();
    });
  });
});