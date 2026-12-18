import { Inject, Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import type { Message, MessageBroker, Unsubscribe } from '@flowforge/messaging';
import { MESSAGE_BROKER } from '../../messaging/messaging.constants';
import { AutomationsService } from './automations.service';
import { AUTOMATION_TRIGGER_TOPIC, type AutomationTriggerEvent } from './automation.events';

@Injectable()
export class AutomationQueueConsumer implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(AutomationQueueConsumer.name);
  private unsubscribe?: Unsubscribe;

  constructor(
    private readonly automationsService: AutomationsService,
    @Inject(MESSAGE_BROKER) private readonly messageBroker: MessageBroker,
  ) {}

  onModuleInit(): void {
    this.unsubscribe = this.messageBroker.subscribe<AutomationTriggerEvent>(AUTOMATION_TRIGGER_TOPIC, (message) =>
      this.handleMessage(message),
    );
    this.logger.log(`Subscribed to ${AUTOMATION_TRIGGER_TOPIC}`);
  }

  onModuleDestroy(): void {
    this.unsubscribe?.();
  }

  private async handleMessage(message: Message<AutomationTriggerEvent>): Promise<void> {
    const { trigger, dealId, tenantId } = message.payload;
    try {
      await this.automationsService.triggerAutomations(trigger, dealId, tenantId);
      this.logger.log(`Automation trigger ${trigger} processed for deal ${dealId}`);
    } catch (error) {
      this.logger.error(
        `Failed to process automation trigger ${trigger} for deal ${dealId}`,
        error instanceof Error ? error.stack : error,
      );
    }
  }
}
