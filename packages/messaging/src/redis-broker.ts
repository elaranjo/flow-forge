import Redis from 'ioredis';
import { randomUUID } from 'crypto';
import type {
  Message,
  MessageBroker,
  MessageHandler,
  PublishOptions,
  SubscribeOptions,
  Unsubscribe,
} from './message-broker';

interface Subscription {
  topic: string;
  handler: MessageHandler;
  options?: SubscribeOptions;
  workers: AbortController[];
}

const DEFAULT_BLOCK_TIMEOUT_SECONDS = 5;
const DEFAULT_DELAY_FLUSH_INTERVAL_MS = 1000;

export class RedisMessageBroker implements MessageBroker {
  private readonly redis: Redis;
  private readonly maintenance: Redis;
  private readonly subscriptions = new Map<string, Subscription>();
  private readonly delayedProcessors = new Map<string, NodeJS.Timeout>();

  constructor(redisUrl: string) {
    this.redis = new Redis(redisUrl, { lazyConnect: true });
    this.maintenance = new Redis(redisUrl, { lazyConnect: true });
  }

  async publish<T>(topic: string, payload: T, options?: PublishOptions): Promise<void> {
    await this.ensureConnected();
    const message: Message<T> = {
      id: randomUUID(),
      topic,
      payload,
      metadata: {
        correlationId: options?.correlationId,
        tenantId: options?.tenantId,
        headers: options?.headers ?? {},
        timestamp: Date.now(),
      },
      attempts: 1,
    };

    if (options?.delayMs && options.delayMs > 0) {
      await this.scheduleDelayedMessage(topic, message, options.delayMs);
    } else {
      await this.enqueueMessage(topic, message);
    }
  }

  subscribe<T>(topic: string, handler: MessageHandler<T>, options?: SubscribeOptions): Unsubscribe {
    const existing = this.subscriptions.get(topic);
    if (existing) {
      const workers = this.startWorkers(topic, handler as MessageHandler, options);
      existing.workers.push(...workers);
      return () => this.stopWorkers(topic, workers);
    }

    const workers = this.startWorkers(topic, handler as MessageHandler, options);
    this.subscriptions.set(topic, { topic, handler: handler as MessageHandler, options, workers });
    this.ensureDelayedProcessor(topic);

    return () => this.stopWorkers(topic, workers);
  }

  private async ensureConnected() {
    if (this.redis.status === 'wait') {
      await this.redis.connect();
    }
    if (this.maintenance.status === 'wait') {
      await this.maintenance.connect();
    }
  }

  private queueKey(topic: string) {
    return `queues:${topic}`;
  }

  private delayedKey(topic: string) {
    return `queues:${topic}:delayed`;
  }

  private async enqueueMessage(topic: string, message: Message) {
    await this.redis.lpush(this.queueKey(topic), JSON.stringify(message));
  }

  private async scheduleDelayedMessage(topic: string, message: Message, delayMs: number) {
    await this.maintenance.zadd(this.delayedKey(topic), Date.now() + delayMs, JSON.stringify(message));
    this.ensureDelayedProcessor(topic);
  }

  private ensureDelayedProcessor(topic: string) {
    if (this.delayedProcessors.has(topic)) {
      return;
    }
    const interval = setInterval(() => {
      void this.flushDelayed(topic);
    }, DEFAULT_DELAY_FLUSH_INTERVAL_MS);
    this.delayedProcessors.set(topic, interval);
  }

  private async flushDelayed(topic: string) {
    await this.ensureConnected();
    const delayedKey = this.delayedKey(topic);
    const queueKey = this.queueKey(topic);
    const now = Date.now();
    const entries = await this.maintenance.zrangebyscore(delayedKey, 0, now, 'LIMIT', 0, 50);
    if (entries.length === 0) return;

    const multi = this.maintenance.multi();
    entries.forEach((entry) => {
      multi.zrem(delayedKey, entry);
      multi.rpush(queueKey, entry);
    });
    await multi.exec();
  }

  private startWorkers(topic: string, handler: MessageHandler, options?: SubscribeOptions) {
    const concurrency = Math.max(1, options?.concurrency ?? 1);
    const controllers: AbortController[] = [];
    for (let i = 0; i < concurrency; i += 1) {
      const controller = new AbortController();
      controllers.push(controller);
      this.runWorkerLoop(topic, handler, controller).catch((error) => {
        console.error(`[RedisMessageBroker] Worker loop failed for topic ${topic}`, error);
      });
    }
    return controllers;
  }

  private stopWorkers(topic: string, controllers: AbortController[]) {
    controllers.forEach((controller) => controller.abort());
    const existing = this.subscriptions.get(topic);
    if (!existing) return;
    existing.workers = existing.workers.filter((worker) => !controllers.includes(worker));
    if (existing.workers.length === 0) {
      this.subscriptions.delete(topic);
      const interval = this.delayedProcessors.get(topic);
      if (interval) {
        clearInterval(interval);
        this.delayedProcessors.delete(topic);
      }
    }
  }

  private async runWorkerLoop(topic: string, handler: MessageHandler, controller: AbortController) {
    await this.ensureConnected();
    const queueKey = this.queueKey(topic);

    while (!controller.signal.aborted) {
      try {
        await this.flushDelayed(topic);
        const result = await this.redis.brpop(queueKey, DEFAULT_BLOCK_TIMEOUT_SECONDS);
        if (!result) {
          continue;
        }
        const [, rawMessage] = result;
        const message = JSON.parse(rawMessage) as Message;

        try {
          await handler(message);
        } catch (error) {
          console.error(`[RedisMessageBroker] Handler failed for topic ${topic}`, error);
          // Requeue the message with an incremented attempt count to avoid data loss.
          message.attempts += 1;
          await this.scheduleDelayedMessage(topic, message, 1000);
        }
      } catch (error) {
        if (controller.signal.aborted) {
          break;
        }
        console.error(`[RedisMessageBroker] Worker loop error for topic ${topic}`, error);
        await new Promise((resolve) => setTimeout(resolve, 1000));
      }
    }
  }
}
