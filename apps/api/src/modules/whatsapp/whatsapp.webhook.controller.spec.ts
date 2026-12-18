import { WhatsAppWebhookController } from './whatsapp.webhook.controller';
import { createHmac } from 'node:crypto';

describe('WhatsAppWebhookController provider sync activation gate', () => {
  it('acknowledges a Meta webhook but does not import messages when tenant sync is off', async () => {
    const parseIncoming = jest.fn();
    const parseDeliveryStatuses = jest.fn().mockReturnValue([]);
    const handleIncomingMessage = jest.fn();
    const prisma = {
      tenant: { findUnique: jest.fn().mockResolvedValue({ id: 'tenant-1' }) },
      whatsAppConnection: { findUnique: jest.fn().mockResolvedValue({ id: 'meta-1' }) },
      providerEnvironmentReadiness: { findUnique: jest.fn().mockResolvedValue({ accepted: true, acceptanceVersion: 'meta-v1' }) },
      tenantProviderActivation: { findUnique: jest.fn().mockResolvedValue({ syncEnabled: false, acceptanceVersion: 'meta-v1' }) },
    };
    const controller = new WhatsAppWebhookController({ parseIncoming, parseDeliveryStatuses } as any, { handleIncomingMessage } as any, prisma as any, {} as any);

    await expect(controller.handleWebhook('tenant-1', { object: 'whatsapp_business_account' })).resolves.toEqual({ ok: true });
    expect(parseIncoming).not.toHaveBeenCalled();
    expect(handleIncomingMessage).not.toHaveBeenCalled();
  });

  it('reconciles Meta delivery status callbacks even while inbound sync is disabled', async () => {
    const reconcileProviderDeliveryEvent = jest.fn().mockResolvedValue({ matched: true });
    const parseDeliveryStatuses = jest.fn().mockReturnValue([{ messageId: 'wamid.1', status: 'delivered', timestamp: new Date('2026-10-22T12:00:00Z'), raw: { id: 'wamid.1' } }]);
    const prisma = {
      tenant: { findUnique: jest.fn().mockResolvedValue({ id: 'tenant-1' }) },
      whatsAppConnection: { findUnique: jest.fn().mockResolvedValue({ id: 'meta-1' }) },
      providerEnvironmentReadiness: { findUnique: jest.fn().mockResolvedValue({ accepted: true, acceptanceVersion: 'meta-v1' }) },
      tenantProviderActivation: { findUnique: jest.fn().mockResolvedValue({ syncEnabled: false, acceptanceVersion: 'meta-v1' }) },
    };
    const rawBody = Buffer.from('verified-meta-webhook');
    const signature = `sha256=${createHmac('sha256', 'test-secret').update(rawBody).digest('hex')}`;
    const controller = new WhatsAppWebhookController({ parseDeliveryStatuses, parseIncoming: jest.fn() } as any, { handleIncomingMessage: jest.fn(), reconcileProviderDeliveryEvent } as any, prisma as any, { get: jest.fn().mockReturnValue('test-secret') } as any);

    await expect(controller.handleWebhook('tenant-1', { entry: [] }, signature, { rawBody })).resolves.toEqual({ ok: true });
    expect(reconcileProviderDeliveryEvent).toHaveBeenCalledWith(expect.objectContaining({ tenantId: 'tenant-1', provider: 'META_WHATSAPP', providerMessageId: 'wamid.1', deliveryStatus: 'SENT' }));
  });
});
