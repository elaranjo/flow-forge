import { Inject, Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import type { Message, MessageBroker, Unsubscribe } from '@flowforge/messaging';
import { MESSAGE_BROKER } from '../../messaging/messaging.constants';
import { NOTIFICATION_CREATED_TOPIC, type NotificationCreatedEvent } from './notification.events';

@Injectable()
export class NotificationQueueConsumer implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(NotificationQueueConsumer.name);
  private unsubscribe?: Unsubscribe;

  constructor(@Inject(MESSAGE_BROKER) private readonly messageBroker: MessageBroker) {}

  onModuleInit(): void {
    this.unsubscribe = this.messageBroker.subscribe<NotificationCreatedEvent>(NOTIFICATION_CREATED_TOPIC, (message) =>
      this.handleMessage(message),
    );
    this.logger.log(`Subscribed to ${NOTIFICATION_CREATED_TOPIC}`);
  }

  onModuleDestroy(): void {
    this.unsubscribe?.();
  }

  private async handleMessage(message: Message<NotificationCreatedEvent>): Promise<void> {
    const { notificationId, tenantId, userId, title } = message.payload;
    // Placeholder: integrate with WebSocket/push/email delivery
    this.logger.log(`Notification ${notificationId} ready for delivery (tenant=${tenantId}, user=${userId}, title=${title})`);
  }
}
