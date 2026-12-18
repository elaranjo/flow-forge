import { InMemoryBroker } from '../src/in-memory-broker';
import type {
  Message,
  MessageHandler,
  MessageMetadata,
  PublishOptions,
  SubscribeOptions,
  Unsubscribe,
  MessageBroker,
} from '../src/message-broker';

describe('MessageBroker interface', () => {
  describe('InMemoryBroker implements MessageBroker', () => {
    it('should have publish method', () => {
      const broker: MessageBroker = new InMemoryBroker();
      expect(typeof broker.publish).toBe('function');
    });

    it('should have subscribe method', () => {
      const broker: MessageBroker = new InMemoryBroker();
      expect(typeof broker.subscribe).toBe('function');
    });

    it('subscribe should return an Unsubscribe function', () => {
      const broker: MessageBroker = new InMemoryBroker();
      const unsubscribe: Unsubscribe = broker.subscribe('test', jest.fn());
      expect(typeof unsubscribe).toBe('function');
    });
  });

  describe('Message type', () => {
    it('should create a valid Message via InMemoryBroker', async () => {
      const broker = new InMemoryBroker();
      const messages: Message[] = [];

      broker.subscribe('test', async (msg) => {
        messages.push(msg);
      });

      await broker.publish('test', { key: 'value' });

      expect(messages.length).toBe(1);
      const msg = messages[0];

      expect(msg).toHaveProperty('id');
      expect(msg).toHaveProperty('topic');
      expect(msg).toHaveProperty('payload');
      expect(msg).toHaveProperty('metadata');
      expect(msg).toHaveProperty('attempts');

      expect(typeof msg.id).toBe('string');
      expect(msg.topic).toBe('test');
      expect(msg.payload).toEqual({ key: 'value' });
      expect(typeof msg.attempts).toBe('number');
    });
  });

  describe('MessageMetadata type', () => {
    it('should include timestamp', async () => {
      const broker = new InMemoryBroker();
      const received: MessageMetadata[] = [];

      broker.subscribe('test', async (msg) => {
        received.push(msg.metadata);
      });

      await broker.publish('test', 'data');

      expect(received.length).toBe(1);
      expect(typeof received[0].timestamp).toBe('number');
      expect(received[0].timestamp).toBeGreaterThan(0);
    });

    it('should forward correlationId and tenantId', async () => {
      const broker = new InMemoryBroker();
      const received: MessageMetadata[] = [];

      broker.subscribe('test', async (msg) => {
        received.push(msg.metadata);
      });

      await broker.publish('test', 'data', {
        correlationId: 'abc',
        tenantId: 'tenant-1',
      });

      expect(received[0].correlationId).toBe('abc');
      expect(received[0].tenantId).toBe('tenant-1');
    });

    it('should forward headers', async () => {
      const broker = new InMemoryBroker();
      const received: MessageMetadata[] = [];

      broker.subscribe('test', async (msg) => {
        received.push(msg.metadata);
      });

      await broker.publish('test', 'data', {
        headers: { 'x-trace': '123' },
      });

      expect(received[0].headers).toEqual({ 'x-trace': '123' });
    });
  });

  describe('PublishOptions type', () => {
    it('should accept delayMs', async () => {
      const broker = new InMemoryBroker();
      const handler = jest.fn();
      broker.subscribe('test', handler);

      // delayMs is accepted as a publish option (type-checks at compile time)
      const options: PublishOptions = { delayMs: 5000, correlationId: 'corr' };
      await broker.publish('test', 'payload', options);

      expect(handler).toHaveBeenCalledTimes(1);
    });

    it('should accept correlationId and tenantId', async () => {
      const broker = new InMemoryBroker();
      const handler = jest.fn();
      broker.subscribe('test', handler);

      await broker.publish('test', 'data', {
        correlationId: 'corr-1',
        tenantId: 'tenant-1',
      });

      const msg = handler.mock.calls[0][0] as Message;
      expect(msg.metadata.correlationId).toBe('corr-1');
      expect(msg.metadata.tenantId).toBe('tenant-1');
    });

    it('should accept empty options object', async () => {
      const broker = new InMemoryBroker();
      const handler = jest.fn();
      broker.subscribe('test', handler);

      await broker.publish('test', 'data', {});

      expect(handler).toHaveBeenCalledTimes(1);
    });

    it('should accept publish with no options', async () => {
      const broker = new InMemoryBroker();
      const handler = jest.fn();
      broker.subscribe('test', handler);

      await broker.publish('test', 'data');

      expect(handler).toHaveBeenCalledTimes(1);
    });
  });

  describe('SubscribeOptions type', () => {
    it('should accept concurrency', () => {
      const broker = new InMemoryBroker();
      const handler: MessageHandler = async () => {};

      // concurrency is accepted (type-checks at compile time)
      const unsubscribe = broker.subscribe('test', handler, { concurrency: 3 });
      expect(typeof unsubscribe).toBe('function');
    });

    it('should accept subscribe with no options', () => {
      const broker = new InMemoryBroker();
      const unsubscribe = broker.subscribe('test', jest.fn());
      expect(typeof unsubscribe).toBe('function');
    });
  });

  describe('MessageHandler type', () => {
    it('should be callable with a Message argument', async () => {
      const broker = new InMemoryBroker();
      const handler: MessageHandler<{ data: string }> = async (msg) => {
        expect(msg.payload.data).toBe('hello');
      };

      broker.subscribe('test', handler);
      await broker.publish('test', { data: 'hello' });
    });

    it('should support void return handlers', async () => {
      const broker = new InMemoryBroker();
      const handler: MessageHandler = (msg) => {
        // void return handler
      };

      const unsubscribe = broker.subscribe('test', handler);
      expect(typeof unsubscribe).toBe('function');
    });
  });

  describe('Unsubscribe type', () => {
    it('should prevent delivery after calling unsubscribe', async () => {
      const broker = new InMemoryBroker();
      const handler = jest.fn();

      const unsubscribe: Unsubscribe = broker.subscribe('test', handler);
      unsubscribe();
      await broker.publish('test', 'data');

      expect(handler).not.toHaveBeenCalled();
    });
  });
});
