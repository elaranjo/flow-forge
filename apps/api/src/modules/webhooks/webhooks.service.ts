import { Inject, Injectable, Logger, UnauthorizedException, NotFoundException } from '@nestjs/common';
import * as crypto from 'crypto';
import { PrismaService } from '../../prisma/prisma.service';
import type { MessageBroker } from '@flowforge/messaging';
import { MESSAGE_BROKER } from '../../messaging/messaging.constants';
import { WEBHOOK_RECEIVED_TOPIC, type WebhookReceivedEvent } from './webhook.events';

type WebhookHandler = (payload: unknown) => Promise<void>;

@Injectable()
export class WebhooksService {
  private readonly logger = new Logger(WebhooksService.name);

  private readonly handlers: Record<string, WebhookHandler> = {
    'stripe.payment.success': (payload) => this.recordDelivery('stripe', 'payment.success', payload),
    'stripe.payment.failed': (payload) => this.recordDelivery('stripe', 'payment.failed', payload),
    'github.push': (payload) => this.recordDelivery('github', 'push', payload),
  };

  constructor(
    private readonly prisma: PrismaService,
    @Inject(MESSAGE_BROKER) private readonly messageBroker: MessageBroker,
  ) {}

  /**
   * Verify HMAC signature for external webhook providers
   */
  verifySignature(rawBody: string, signature: string, secret: string): boolean {
    if (!signature || !secret) {
      return false;
    }

    try {
      const cleanSig = signature.replace(/^(sha256=|v1=)/, '');
      const expected = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
      const sigBuf = Buffer.from(cleanSig, 'hex');
      const expBuf = Buffer.from(expected, 'hex');

      if (sigBuf.length !== expBuf.length) {
        return false;
      }

      return crypto.timingSafeEqual(sigBuf, expBuf);
    } catch {
      return false;
    }
  }

  /**
   * Handle incoming external webhook targeted by unique token
   */
  async handleIncomingByToken(
    token: string,
    payload: unknown,
    headers: Record<string, string | string[] | undefined> = {},
  ): Promise<{ success: boolean; eventId?: string }> {
    // Lookup webhook subscription or tenant by token
    const subscription = await (this.prisma as any).webhookSubscription?.findFirst?.({
      where: { token, active: true },
    }).catch(() => null);

    const tenantId = subscription?.tenantId || 'system';

    if (subscription?.secret) {
      const signatureHeader =
        (headers['x-signature-256'] as string) ||
        (headers['x-hub-signature-256'] as string) ||
        (headers['stripe-signature'] as string);

      const isValid = this.verifySignature(JSON.stringify(payload), signatureHeader, subscription.secret);
      if (!isValid) {
        throw new UnauthorizedException('Invalid webhook signature');
      }
    }

    const eventRecord = await (this.prisma as any).webhookEvent.create({
      data: {
        eventType: subscription?.eventType || 'incoming.custom',
        payload: payload as object,
        status: 'RECEIVED',
        tenantId,
      },
    });

    const event: WebhookReceivedEvent = {
      provider: subscription?.provider || 'custom',
      eventType: subscription?.eventType || 'incoming.custom',
      payload,
    };

    await this.messageBroker.publish(WEBHOOK_RECEIVED_TOPIC, event);
    this.logger.log(`Received incoming webhook for tenant ${tenantId} via token ${token}`);

    return {
      success: true,
      eventId: eventRecord.id,
    };
  }

  async handleWebhookEvent(event: WebhookReceivedEvent): Promise<void> {
    const key = `${event.provider}.${event.eventType}`;
    const handler = this.handlers[key];

    if (handler) {
      this.logger.log(`Routing webhook to handler: ${key}`);
      await handler(event.payload);
      return;
    }

    this.logger.warn(`Unhandled webhook event: ${key}`);
  }

  private async recordDelivery(provider: string, eventType: string, payload: unknown): Promise<void> {
    this.logger.log(`Recording webhook delivery: ${provider}.${eventType}`);
    await (this.prisma as any).webhookEvent.create({
      data: {
        eventType,
        payload: payload as object,
        status: 'SENT',
        tenantId: 'system',
      },
    });
  }
}
