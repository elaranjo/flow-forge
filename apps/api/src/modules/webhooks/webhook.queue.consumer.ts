import { Inject, Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import type { Message, MessageBroker, Unsubscribe } from '@flowforge/messaging';
import { MESSAGE_BROKER } from '../../messaging/messaging.constants';
import { WEBHOOK_RECEIVED_TOPIC, type WebhookReceivedEvent } from './webhook.events';
import { WebhooksService } from './webhooks.service';

@Injectable()
export class WebhookQueueConsumer implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(WebhookQueueConsumer.name);
  private unsubscribe?: Unsubscribe;

  constructor(
    private readonly webhooksService: WebhooksService,
    @Inject(MESSAGE_BROKER) private readonly messageBroker: MessageBroker,
  ) {}

  onModuleInit(): void {
    this.unsubscribe = this.messageBroker.subscribe<WebhookReceivedEvent>(WEBHOOK_RECEIVED_TOPIC, (message) =>
      this.handleMessage(message),
    );
    this.logger.log(`Subscribed to ${WEBHOOK_RECEIVED_TOPIC}`);
  }

  onModuleDestroy(): void {
    this.unsubscribe?.();
  }

  private async handleMessage(message: Message<WebhookReceivedEvent>): Promise<void> {
    try {
      await this.webhooksService.handleWebhookEvent(message.payload);
    } catch (error) {
      this.logger.error(
        `Failed to process webhook ${message.payload.eventType}`,
        error instanceof Error ? error.stack : error,
      );
    }
  }
}
