import type { PubSubBroker, PubSubHandler, PubSubUnsubscribe } from './pub-sub-broker';

interface Subscription {
  channel: string;
  handler: PubSubHandler;
}

export class InMemoryPubSubBroker implements PubSubBroker {
  private subscriptions: Subscription[] = [];

  async publish<T = unknown>(channel: string, payload: T): Promise<void> {
    const subscribers = this.subscriptions.filter((sub) => sub.channel === channel);
    for (const subscriber of subscribers) {
      void Promise.resolve().then(() => subscriber.handler(payload));
    }
  }

  subscribe<T = unknown>(channel: string, handler: PubSubHandler<T>): PubSubUnsubscribe {
    const sub: Subscription = { channel, handler: handler as PubSubHandler };
    this.subscriptions.push(sub);

    return () => {
      this.subscriptions = this.subscriptions.filter((s) => s !== sub);
    };
  }
}
