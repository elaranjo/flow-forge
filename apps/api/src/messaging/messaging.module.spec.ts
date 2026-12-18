import { Test } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { MessagingModule } from './messaging.module';
import { EVENT_BUS_BROKER, MESSAGE_BROKER } from './messaging.constants';
import {
  InMemoryBroker,
  InMemoryPubSubBroker,
  RedisMessageBroker,
  RedisPubSubBroker,
} from '@flowforge/messaging';

jest.mock('@flowforge/messaging', () => ({
  InMemoryBroker: jest.fn().mockImplementation(() => ({ kind: 'memory' })),
  RedisMessageBroker: jest.fn().mockImplementation((url: string) => ({ kind: 'redis', url })),
  InMemoryPubSubBroker: jest.fn().mockImplementation(() => ({ kind: 'pubsub-memory' })),
  RedisPubSubBroker: jest.fn().mockImplementation((url: string) => ({ kind: 'pubsub-redis', url })),
}));

const buildConfigService = (values: Record<string, string | undefined>) => ({
  get: jest.fn((key: string) => values[key]),
});

describe('MessagingModule', () => {
  afterEach(() => {
    jest.clearAllMocks();
  });

  it('should default to the in-memory broker when MESSAGE_BROKER is not set', async () => {
    const configService = buildConfigService({});

    const moduleRef = await Test.createTestingModule({
      imports: [MessagingModule],
    })
      .overrideProvider(ConfigService)
      .useValue(configService)
      .compile();

    const broker = moduleRef.get(MESSAGE_BROKER);

    expect(InMemoryBroker).toHaveBeenCalledTimes(1);
    expect(RedisMessageBroker).not.toHaveBeenCalled();
    expect(broker).toEqual({ kind: 'memory' });
  });

  it('should return the in-memory broker when MESSAGE_BROKER=memory', async () => {
    const configService = buildConfigService({ MESSAGE_BROKER: 'memory' });

    const moduleRef = await Test.createTestingModule({
      imports: [MessagingModule],
    })
      .overrideProvider(ConfigService)
      .useValue(configService)
      .compile();

    const broker = moduleRef.get(MESSAGE_BROKER);

    expect(InMemoryBroker).toHaveBeenCalledTimes(1);
    expect(RedisMessageBroker).not.toHaveBeenCalled();
    expect(broker).toEqual({ kind: 'memory' });
  });

  it('should build a Redis broker when MESSAGE_BROKER=redis', async () => {
    const configService = buildConfigService({
      MESSAGE_BROKER: 'redis',
      REDIS_URL: 'redis://localhost:6379',
    });

    const moduleRef = await Test.createTestingModule({
      imports: [MessagingModule],
    })
      .overrideProvider(ConfigService)
      .useValue(configService)
      .compile();

    const broker = moduleRef.get(MESSAGE_BROKER);

    expect(RedisMessageBroker).toHaveBeenCalledWith('redis://localhost:6379');
    expect(InMemoryBroker).not.toHaveBeenCalled();
    expect(broker).toEqual({ kind: 'redis', url: 'redis://localhost:6379' });
  });

  it('should throw when MESSAGE_BROKER=redis without REDIS_URL', async () => {
    const configService = buildConfigService({ MESSAGE_BROKER: 'redis' });

    await expect(
      Test.createTestingModule({
        imports: [MessagingModule],
      })
        .overrideProvider(ConfigService)
        .useValue(configService)
        .compile(),
    ).rejects.toThrow('REDIS_URL or REDIS_CONNECTION_STRING must be configured when MESSAGE_BROKER=redis');
  });

  describe('EVENT_BUS_BROKER selection', () => {
    it('should default to the in-memory pub/sub broker when MESSAGE_BROKER is not set', async () => {
      const configService = buildConfigService({});

      const moduleRef = await Test.createTestingModule({
        imports: [MessagingModule],
      })
        .overrideProvider(ConfigService)
        .useValue(configService)
        .compile();

      const broker = moduleRef.get(EVENT_BUS_BROKER);

      expect(InMemoryPubSubBroker).toHaveBeenCalledTimes(1);
      expect(RedisPubSubBroker).not.toHaveBeenCalled();
      expect(broker).toEqual({ kind: 'pubsub-memory' });
    });

    it('should build a Redis pub/sub broker when MESSAGE_BROKER=redis', async () => {
      const configService = buildConfigService({
        MESSAGE_BROKER: 'redis',
        REDIS_URL: 'redis://localhost:6379',
      });

      const moduleRef = await Test.createTestingModule({
        imports: [MessagingModule],
      })
        .overrideProvider(ConfigService)
        .useValue(configService)
        .compile();

      const broker = moduleRef.get(EVENT_BUS_BROKER);

      expect(RedisPubSubBroker).toHaveBeenCalledWith('redis://localhost:6379');
      expect(InMemoryPubSubBroker).not.toHaveBeenCalled();
      expect(broker).toEqual({ kind: 'pubsub-redis', url: 'redis://localhost:6379' });
    });
  });
});
