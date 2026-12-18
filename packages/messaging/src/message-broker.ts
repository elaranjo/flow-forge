export interface PublishOptions {
  delayMs?: number;
  correlationId?: string;
  tenantId?: string;
  headers?: Record<string, string>;
}

export interface SubscribeOptions {
  concurrency?: number;
}

export interface MessageMetadata {
  correlationId?: string;
  tenantId?: string;
  headers?: Record<string, string>;
  timestamp: number;
}

export interface Message<T = unknown> {
  id: string;
  topic: string;
  payload: T;
  metadata: MessageMetadata;
  attempts: number;
}

export type MessageHandler<T = unknown> = (message: Message<T>) => Promise<void> | void;

export type Unsubscribe = () => void;

export interface MessageBroker {
  publish<T = unknown>(topic: string, payload: T, options?: PublishOptions): Promise<void>;
  subscribe<T = unknown>(topic: string, handler: MessageHandler<T>, options?: SubscribeOptions): Unsubscribe;
}
