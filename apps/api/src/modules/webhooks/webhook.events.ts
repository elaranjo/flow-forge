export const WEBHOOK_RECEIVED_TOPIC = 'webhook.received';

export interface WebhookReceivedEvent {
  provider: string;
  eventType: string;
  payload: unknown;
}
