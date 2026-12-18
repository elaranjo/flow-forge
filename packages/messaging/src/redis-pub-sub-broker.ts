import Redis from 'ioredis';
import type { PubSubBroker, PubSubHandler, PubSubUnsubscribe } from './pub-sub-broker';

const CHANNEL_PREFIX = 'events:';

interface Subscription {
  channel: string;
  handler: PubSubHandler;
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export class RedisPubSubBroker implements PubSubBroker {
  private readonly pub: Redis;
  private readonly sub: Redis;
  private readonly subscriptions = new Map<string, Subscription[]>();

  constructor(redisUrl: string) {
    this.pub = new Redis(redisUrl, { lazyConnect: true });
    this.sub = new Redis(redisUrl, { lazyConnect: true });

    this.pub.on('error', (error: Error) => {
      console.error('[RedisPubSubBroker] Pub connection error:', error.message);
    });
    this.sub.on('error', (error: Error) => {
      console.error('[RedisPubSubBroker] Sub connection error:', error.message);
    });

    this.sub.on('message', (channel, raw) => {
      const subs = this.subscriptions.get(channel);
      if (!subs) return;
      let payload: unknown = raw;
      try {
        payload = JSON.parse(raw);
      } catch {
        // keep raw string when not JSON
      }
      for (const sub of subs) {
        sub.handler(payload);
      }
    });

    this.sub.on('reconnect', () => {
      this.resubscribeAll().catch((error: unknown) => {
        console.error(
          '[RedisPubSubBroker] Failed to resubscribe after reconnect:',
          error instanceof Error ? error.message : String(error),
        );
      });
    });
  }

  async publish<T = unknown>(channel: string, payload: T): Promise<void> {
    await this.ensureConnected(this.pub);
    const fullChannel = `${CHANNEL_PREFIX}${channel}`;
    await this.pub.publish(fullChannel, JSON.stringify(payload));
  }

  subscribe<T = unknown>(channel: string, handler: PubSubHandler<T>): PubSubUnsubscribe {
    const fullChannel = `${CHANNEL_PREFIX}${channel}`;
    const sub: Subscription = { channel: fullChannel, handler: handler as PubSubHandler };
    const existing = this.subscriptions.get(fullChannel) ?? [];
    existing.push(sub);
    this.subscriptions.set(fullChannel, existing);
    this.ensureSubscribed(fullChannel).catch((error: unknown) => {
      console.error(
        `[RedisPubSubBroker] Failed to subscribe to ${fullChannel}:`,
        error instanceof Error ? error.message : String(error),
      );
    });

    return () => {
      const subs = this.subscriptions.get(fullChannel);
      if (!subs) return;
      const remaining = subs.filter((s) => s !== sub);
      if (remaining.length === 0) {
        this.subscriptions.delete(fullChannel);
        void this.sub.unsubscribe(fullChannel).catch(() => undefined);
      } else {
        this.subscriptions.set(fullChannel, remaining);
      }
    };
  }

  private async ensureConnected(client: Redis): Promise<void> {
    const status = () => client.status as string;
    if (status() === 'wait' || status() === 'end') {
      await client.connect();
      return;
    }
    if (status() === 'connecting' || status() === 'reconnecting') {
      for (let attempt = 0; attempt < 20; attempt += 1) {
        await sleep(50);
        if (status() === 'ready') return;
        if (status() === 'wait' || status() === 'end') {
          await client.connect();
          return;
        }
      }
      throw new Error(`Redis connection did not become ready (status: ${status()})`);
    }
  }

  private async ensureSubscribed(channel: string): Promise<void> {
    await this.ensureConnected(this.sub);
    await this.sub.subscribe(channel);
  }

  private async resubscribeAll(): Promise<void> {
    const channels = Array.from(this.subscriptions.keys());
    if (channels.length === 0) return;
    await this.ensureConnected(this.sub);
    await this.sub.subscribe(...channels);
  }
}