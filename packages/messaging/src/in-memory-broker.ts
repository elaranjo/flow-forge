import { MessageBroker, PublishOptions, SubscribeOptions, Message, MessageHandler, Unsubscribe } from './message-broker';
import { randomUUID } from 'crypto';

interface Subscription<T = unknown> {
  topic: string;
  handler: MessageHandler<T>;
  options?: SubscribeOptions;
}

export class InMemoryBroker implements MessageBroker {
  private subscriptions: Subscription<any>[] = [];

  async publish<T>(topic: string, payload: T, options?: PublishOptions): Promise<void> {
    const metadata = {
      correlationId: options?.correlationId,
      tenantId: options?.tenantId,
      headers: options?.headers ?? {},
      timestamp: Date.now(),
    };

    const message: Message<T> = {
      id: randomUUID(),
      topic,
      payload,
      metadata,
      attempts: 1,
    };

    const subscribers = this.subscriptions.filter((sub) => sub.topic === topic);
    for (const subscriber of subscribers) {
      // Execute handler async but don't await sequentially to simulate concurrency
      void Promise.resolve().then(() => subscriber.handler(message));
    }
  }

  subscribe<T>(topic: string, handler: MessageHandler<T>, options?: SubscribeOptions): Unsubscribe {
    const sub: Subscription<T> = { topic, handler, options };
    this.subscriptions.push(sub);

    return () => {
      this.subscriptions = this.subscriptions.filter((s) => s !== sub);
    };
  }
}
