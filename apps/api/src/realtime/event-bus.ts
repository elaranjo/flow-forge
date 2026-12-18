import type { PubSubBroker, PubSubUnsubscribe } from '@flowforge/messaging';
import { InMemoryPubSubBroker } from '@flowforge/messaging';

export class EventBus {
  private broker: PubSubBroker;
  private readonly unsubscribers = new Map<string, Map<(...args: any[]) => void, PubSubUnsubscribe>>();

  constructor(broker?: PubSubBroker) {
    this.broker = broker ?? new InMemoryPubSubBroker();
  }

  setBroker(broker: PubSubBroker): void {
    this.broker = broker;
  }

  on(event: string, listener: (...args: any[]) => void): void {
    const unsub = this.broker.subscribe(event, (payload: unknown) => {
      listener(payload);
    });
    let listeners = this.unsubscribers.get(event);
    if (!listeners) {
      listeners = new Map();
      this.unsubscribers.set(event, listeners);
    }
    listeners.set(listener, unsub);
  }

  off(event: string, listener: (...args: any[]) => void): void {
    const listeners = this.unsubscribers.get(event);
    if (!listeners) return;
    const unsub = listeners.get(listener);
    if (unsub) {
      unsub();
      listeners.delete(listener);
    }
    if (listeners.size === 0) {
      this.unsubscribers.delete(event);
    }
  }

  emit(event: string, payload: any): void {
    Promise.resolve(this.broker.publish(event, payload)).catch((error: unknown) => {
      console.error(
        `[EventBus] Failed to publish event "${event}":`,
        error instanceof Error ? error.message : String(error),
      );
    });
  }
}

export const eventBus = new EventBus();
