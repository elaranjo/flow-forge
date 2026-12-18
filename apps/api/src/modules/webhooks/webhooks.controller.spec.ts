import { Test, TestingModule } from '@nestjs/testing';
import { BadRequestException } from '@nestjs/common';
import { WebhooksController } from './webhooks.controller';
import { WebhooksService } from './webhooks.service';
import { MESSAGE_BROKER } from '../../messaging/messaging.constants';
import type { MessageBroker } from '@flowforge/messaging';
import { WEBHOOK_RECEIVED_TOPIC } from './webhook.events';

const makeBrokerMock = (): jest.Mocked<MessageBroker> => ({
  publish: jest.fn(),
  subscribe: jest.fn(),
});

describe('WebhooksController', () => {
  let controller: WebhooksController;
  let broker: jest.Mocked<MessageBroker>;
  let mockWebhooksService: any;

  beforeEach(async () => {
    broker = makeBrokerMock();
    mockWebhooksService = {
      handleIncomingByToken: jest.fn().mockResolvedValue({ success: true, eventId: 'evt_123' }),
    };

    const module: TestingModule = await Test.createTestingModule({
      controllers: [WebhooksController],
      providers: [
        { provide: MESSAGE_BROKER, useValue: broker },
        { provide: WebhooksService, useValue: mockWebhooksService },
      ],
    }).compile();

    controller = module.get<WebhooksController>(WebhooksController);
  });

  it('should be defined', () => {
    expect(controller).toBeDefined();
  });

  describe('receive', () => {
    it('publishes a valid webhook to the topic and returns accepted', async () => {
      const body = {
        provider: 'stripe',
        eventType: 'payment.success',
        payload: { id: 'evt_123' },
      };

      const result = await controller.receive(body);

      expect(result).toEqual({ accepted: true });
      expect(broker.publish).toHaveBeenCalledWith(WEBHOOK_RECEIVED_TOPIC, {
        provider: 'stripe',
        eventType: 'payment.success',
        payload: { id: 'evt_123' },
      });
    });

    it('defaults eventType when omitted', async () => {
      const body = {
        provider: 'github',
        payload: { ref: 'main' },
      };

      const result = await controller.receive(body);

      expect(result).toEqual({ accepted: true });
      expect(broker.publish).toHaveBeenCalledWith(WEBHOOK_RECEIVED_TOPIC, {
        provider: 'github',
        eventType: 'default',
        payload: { ref: 'main' },
      });
    });

    it('rejects a payload missing provider with 400', async () => {
      const body = { eventType: 'payment.success', payload: { id: 'evt_123' } };

      await expect(controller.receive(body)).rejects.toBeInstanceOf(BadRequestException);
      expect(broker.publish).not.toHaveBeenCalled();
    });

    it('rejects a payload missing payload with 400', async () => {
      const body = { provider: 'stripe', eventType: 'payment.success' };

      await expect(controller.receive(body)).rejects.toBeInstanceOf(BadRequestException);
      expect(broker.publish).not.toHaveBeenCalled();
    });
  });

  describe('receiveByToken', () => {
    it('routes token-based webhook to WebhooksService', async () => {
      const payload = { event: 'custom_event' };
      const headers = { 'x-signature-256': 'abc' };

      const res = await controller.receiveByToken('token_xyz', payload, headers);
      expect(res).toEqual({ success: true, eventId: 'evt_123' });
      expect(mockWebhooksService.handleIncomingByToken).toHaveBeenCalledWith('token_xyz', payload, headers);
    });
  });
});
