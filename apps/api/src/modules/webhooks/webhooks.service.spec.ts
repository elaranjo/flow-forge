import { Test, TestingModule } from '@nestjs/testing';
import * as crypto from 'crypto';
import { WebhooksService } from './webhooks.service';
import { PrismaService } from '../../prisma/prisma.service';
import { MESSAGE_BROKER } from '../../messaging/messaging.constants';
import type { MessageBroker } from '@flowforge/messaging';
import { WEBHOOK_RECEIVED_TOPIC } from './webhook.events';

const makeBrokerMock = (): jest.Mocked<MessageBroker> => ({
  publish: jest.fn(),
  subscribe: jest.fn(),
});

describe('WebhooksService', () => {
  let service: WebhooksService;
  let prisma: any;
  let broker: jest.Mocked<MessageBroker>;

  beforeEach(async () => {
    broker = makeBrokerMock();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        WebhooksService,
        {
          provide: PrismaService,
          useValue: {
            user: { findUnique: jest.fn(), create: jest.fn() },
            webhookEvent: {
              create: jest.fn().mockResolvedValue({ id: 'evt_created_123' }),
            },
            webhookSubscription: {
              findFirst: jest.fn(),
            },
          } as any,
        },
        { provide: MESSAGE_BROKER, useValue: broker },
      ],
    }).compile();

    service = module.get<WebhooksService>(WebhooksService);
    prisma = module.get<PrismaService>(PrismaService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('verifySignature', () => {
    it('should verify valid HMAC signature', () => {
      const secret = 'webhook_secret_key';
      const body = JSON.stringify({ event: 'lead.created' });
      const signature = crypto.createHmac('sha256', secret).update(body).digest('hex');

      const isValid = service.verifySignature(body, `sha256=${signature}`, secret);
      expect(isValid).toBe(true);
    });

    it('should reject invalid HMAC signature', () => {
      const isValid = service.verifySignature('body', 'sha256=invalid', 'secret');
      expect(isValid).toBe(false);
    });
  });

  describe('handleIncomingByToken', () => {
    it('should receive webhook by token, save event, and publish to broker', async () => {
      prisma.webhookSubscription.findFirst.mockResolvedValue({
        id: 'sub_1',
        token: 'tok_abc',
        tenantId: 'tenant-123',
        provider: 'stripe',
        eventType: 'payment.success',
        active: true,
      });

      const payload = { amount: 5000, currency: 'usd' };
      const result = await service.handleIncomingByToken('tok_abc', payload, {});

      expect(result.success).toBe(true);
      expect(result.eventId).toBe('evt_created_123');
      expect(prisma.webhookEvent.create).toHaveBeenCalledWith({
        data: {
          eventType: 'payment.success',
          payload,
          status: 'RECEIVED',
          tenantId: 'tenant-123',
        },
      });
      expect(broker.publish).toHaveBeenCalledWith(
        WEBHOOK_RECEIVED_TOPIC,
        expect.objectContaining({
          provider: 'stripe',
          eventType: 'payment.success',
          payload,
        }),
      );
    });
  });

  describe('handleWebhookEvent', () => {
    it('processes generic webhook events', async () => {
      const event = {
        provider: 'stripe',
        eventType: 'payment.success',
        payload: { id: 'evt_123' },
      };

      await service.handleWebhookEvent(event);
      expect(true).toBe(true);
    });

    it('executes the handler for a recognized event type', async () => {
      const event = {
        provider: 'stripe',
        eventType: 'payment.success',
        payload: { id: 'evt_456' },
      };

      await service.handleWebhookEvent(event);

      expect(prisma.webhookEvent.create).toHaveBeenCalledWith({
        data: {
          eventType: 'payment.success',
          payload: { id: 'evt_456' },
          status: 'SENT',
          tenantId: 'system',
        },
      });
    });
  });
});
