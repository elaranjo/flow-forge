import {
  BadRequestException,
  Body,
  Controller,
  Headers,
  HttpCode,
  HttpStatus,
  Inject,
  Logger,
  Param,
  Post,
  Req,
} from '@nestjs/common';
import type { Request } from 'express';
import type { MessageBroker } from '@flowforge/messaging';
import { MESSAGE_BROKER } from '../../messaging/messaging.constants';
import { WEBHOOK_RECEIVED_TOPIC } from './webhook.events';
import { WebhookReceiveSchema, type WebhookReceiveInput } from './webhooks.dto';
import { WebhooksService } from './webhooks.service';

@Controller('webhooks')
export class WebhooksController {
  private readonly logger = new Logger(WebhooksController.name);

  constructor(
    @Inject(MESSAGE_BROKER) private readonly messageBroker: MessageBroker,
    private readonly webhooksService: WebhooksService,
  ) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  async receive(@Body() body: unknown): Promise<{ accepted: true }> {
    const parsed = WebhookReceiveSchema.safeParse(body);
    if (!parsed.success) {
      this.logger.warn(`Rejected webhook with invalid body: ${parsed.error.message}`);
      throw new BadRequestException('Invalid webhook payload: provider and payload are required');
    }

    const input: WebhookReceiveInput = parsed.data;
    const event = {
      provider: input.provider,
      eventType: input.eventType ?? 'default',
      payload: input.payload,
    };

    await this.messageBroker.publish(WEBHOOK_RECEIVED_TOPIC, event);
    this.logger.log(`Accepted webhook from provider: ${event.provider}, eventType: ${event.eventType}`);
    return { accepted: true };
  }

  @Post('incoming/:token')
  @HttpCode(HttpStatus.OK)
  async receiveByToken(
    @Param('token') token: string,
    @Body() payload: unknown,
    @Headers() headers: Record<string, string | string[] | undefined>,
  ): Promise<{ success: boolean; eventId?: string }> {
    return this.webhooksService.handleIncomingByToken(token, payload, headers);
  }
}
