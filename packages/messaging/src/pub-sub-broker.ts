export type PubSubHandler<T = unknown> = (payload: T) => void;

export type PubSubUnsubscribe = () => void;

export interface PubSubBroker {
  publish<T = unknown>(channel: string, payload: T): Promise<void>;
  subscribe<T = unknown>(channel: string, handler: PubSubHandler<T>): PubSubUnsubscribe;
}
