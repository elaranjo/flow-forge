import { TwilioWhatsAppWebhookController } from './twilio-whatsapp.webhook.controller';

describe('TwilioWhatsAppWebhookController provider sync activation gate', () => {
  it('acknowledges a Twilio webhook but does not import messages when tenant sync is off', async () => {
    const parseIncoming = jest.fn();
    const handleIncomingMessage = jest.fn();
    const prisma = {
      tenant: { findUnique: jest.fn().mockResolvedValue({ id: 'tenant-1' }) },
      twilioWhatsAppConnection: { findUnique: jest.fn().mockResolvedValue({ id: 'twilio-1', authToken: 'test-auth' }) },
      providerEnvironmentReadiness: { findUnique: jest.fn().mockResolvedValue({ accepted: true, acceptanceVersion: 'twilio-v1' }) },
      tenantProviderActivation: { findUnique: jest.fn().mockResolvedValue({ syncEnabled: false, acceptanceVersion: 'twilio-v1' }) },
    };
    const controller = new TwilioWhatsAppWebhookController(
      { parseIncoming } as any,
      { handleIncomingMessage } as any,
      prisma as any,
      { get: jest.fn().mockReturnValue(undefined) } as any,
      {} as any,
    );

    await expect(controller.handleWebhook('tenant-1', { To: 'whatsapp:+15551234567' }, {}, { protocol: 'https', path: '/webhooks/twilio/whatsapp/tenant-1' })).resolves.toEqual({ ok: true });
    expect(parseIncoming).not.toHaveBeenCalled();
    expect(handleIncomingMessage).not.toHaveBeenCalled();
  });

  it('reconciles Twilio delivery status callbacks even while inbound sync is disabled', async () => {
    const reconcileProviderDeliveryEvent = jest.fn().mockResolvedValue({ matched: true });
    const prisma = {
      tenant: { findUnique: jest.fn().mockResolvedValue({ id: 'tenant-1' }) },
      twilioWhatsAppConnection: { findUnique: jest.fn().mockResolvedValue({ id: 'twilio-1', authToken: 'test-auth' }) },
      providerEnvironmentReadiness: { findUnique: jest.fn().mockResolvedValue({ accepted: true, acceptanceVersion: 'twilio-v1' }) },
      tenantProviderActivation: { findUnique: jest.fn().mockResolvedValue({ syncEnabled: false, acceptanceVersion: 'twilio-v1' }) },
    };
    const validateSignature = jest.fn();
    const controller = new TwilioWhatsAppWebhookController(
      { parseIncoming: jest.fn(), validateSignature } as any,
      { handleIncomingMessage: jest.fn(), reconcileProviderDeliveryEvent } as any,
      prisma as any,
      { get: jest.fn().mockReturnValue(undefined) } as any,
      {} as any,
    );

    await expect(controller.handleWebhook('tenant-1', { MessageSid: 'SM123', MessageStatus: 'delivered', EventDate: '2026-10-22T12:00:00Z' }, { 'x-twilio-signature': 'valid-signature' }, { protocol: 'https', path: '/webhooks/twilio/whatsapp/tenant-1', get: () => 'api.example.test' })).resolves.toEqual({ ok: true });
    expect(validateSignature).toHaveBeenCalled();
    expect(reconcileProviderDeliveryEvent).toHaveBeenCalledWith(expect.objectContaining({ tenantId: 'tenant-1', provider: 'TWILIO_WHATSAPP', providerMessageId: 'SM123', deliveryStatus: 'SENT' }));
  });
});
