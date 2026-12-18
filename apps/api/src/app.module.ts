import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { APP_GUARD, APP_FILTER } from '@nestjs/core';
import { ThrottlerModule, ThrottlerGuard } from '@nestjs/throttler';
import { CacheModule } from '@nestjs/cache-manager';
import { redisStore } from 'cache-manager-redis-yet';
import { BullModule } from '@nestjs/bullmq';
import { GlobalExceptionFilter } from './common/filters/global-exception.filter';
import {
  AutomationDomainModule,
  CommunicationDomainModule,
  CrmDomainModule,
  GovernanceDomainModule,
  PlatformDomainModule,
} from './app.domain-modules';
import { TrpcModule } from './trpc/trpc.module';

function getRedisConnectionConfig(): {
  host: string;
  port: number;
  password?: string;
} | null {
  const redisUrl = process.env.REDIS_URL || process.env.REDIS_CONNECTION_STRING;
  if (redisUrl) {
    const parsed = new URL(redisUrl);
    return {
      host: parsed.hostname,
      port: parsed.port ? parseInt(parsed.port, 10) : 6379,
      password: parsed.password || undefined,
    };
  }

  if (process.env.REDIS_HOST) {
    return {
      host: process.env.REDIS_HOST,
      port: parseInt(process.env.REDIS_PORT || '6379', 10),
      password: process.env.REDIS_PASSWORD,
    };
  }

  return null;
}

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    EventEmitterModule.forRoot(),
    ThrottlerModule.forRoot([
      {
        ttl: 60000, // 1 minuto (60 segundos)
        limit: 100, // 100 requests por janela de 1 minuto
      },
    ]),
    CacheModule.registerAsync({
      isGlobal: true,
      useFactory: async () => {
        const redisConnection = getRedisConnectionConfig();

        if (redisConnection) {
          const store = await redisStore({
            socket: {
              host: redisConnection.host,
              port: redisConnection.port,
            },
            password: redisConnection.password,
            ttl: 300 * 1000, // 5 min default TTL
          });
          // node-redis emits 'error' on connection loss; without a listener
          // the unhandled event crashes the Node process.
          store.client.on('error', (error: Error) => {
            console.error('[CacheRedis] Redis cache connection error:', error.message);
          });
          return {
            store,
          };
        }

        // Fallback to in-memory cache (development)
        return {
          ttl: 300 * 1000, // 5 min default TTL
          max: 100, // Maximum number of items in cache
        };
      },
    }),
    // BullMQ for background job processing (AGENT-403)
    BullModule.forRoot({
      connection:
        getRedisConnectionConfig() ?? {
          host: 'localhost',
          port: 6379,
        },
    }),
    TrpcModule,
    PlatformDomainModule,
    CrmDomainModule,
    CommunicationDomainModule,
    AutomationDomainModule,
    GovernanceDomainModule,
  ],
  providers: [
    {
      provide: APP_GUARD,
      useClass: ThrottlerGuard,
    },
    {
      provide: APP_FILTER,
      useClass: GlobalExceptionFilter,
    },
  ],
})
export class AppModule {}
