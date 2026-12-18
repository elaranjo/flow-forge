import { Global, Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import {
  InMemoryBroker,
  InMemoryPubSubBroker,
  RedisMessageBroker,
  RedisPubSubBroker,
} from '@flowforge/messaging';
import { EVENT_BUS_BROKER, MESSAGE_BROKER } from './messaging.constants';

type BrokerType = 'memory' | 'redis';

@Global()
@Module({
  imports: [ConfigModule],
  providers: [
    {
      provide: MESSAGE_BROKER,
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        const provider = (config.get<string>('MESSAGE_BROKER') as BrokerType) ?? 'memory';
        switch (provider) {
          case 'redis': {
            const redisUrl =
              config.get<string>('REDIS_URL') ||
              config.get<string>('REDIS_CONNECTION_STRING');
            if (!redisUrl) {
              throw new Error(
                'REDIS_URL or REDIS_CONNECTION_STRING must be configured when MESSAGE_BROKER=redis',
              );
            }
            return new RedisMessageBroker(redisUrl);
          }
          default:
            return new InMemoryBroker();
        }
      },
    },
    {
      provide: EVENT_BUS_BROKER,
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        const provider = (config.get<string>('MESSAGE_BROKER') as BrokerType) ?? 'memory';
        switch (provider) {
          case 'redis': {
            const redisUrl =
              config.get<string>('REDIS_URL') ||
              config.get<string>('REDIS_CONNECTION_STRING');
            if (!redisUrl) {
              throw new Error(
                'REDIS_URL or REDIS_CONNECTION_STRING must be configured when MESSAGE_BROKER=redis',
              );
            }
            return new RedisPubSubBroker(redisUrl);
          }
          default:
            return new InMemoryPubSubBroker();
        }
      },
    },
  ],
  exports: [MESSAGE_BROKER, EVENT_BUS_BROKER],
})
export class MessagingModule { }
