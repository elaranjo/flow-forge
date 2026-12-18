import { WhatsAppConnector } from './whatsapp.connector';

describe('WhatsAppConnector provider activation gate', () => {
  afterEach(() => jest.restoreAllMocks());

  it('does not call Meta when tenant sending is not activated for the accepted environment', async () => {
    const prisma = {
      providerEnvironmentReadiness: { findUnique: jest.fn().mockResolvedValue({ accepted: true, acceptanceVersion: 'meta-v1' }) },
      tenantProviderActivation: { findUnique: jest.fn().mockResolvedValue({ sendEnabled: false, acceptanceVersion: 'meta-v1' }) },
      whatsAppConnection: { findUnique: jest.fn() },
    };
    const fetchSpy = jest.spyOn(global, 'fetch');
    const connector = new WhatsAppConnector(prisma as any);

    await expect(connector.sendMessage({ tenantId: 'tenant-1', to: '+15551234567', text: 'Hello' }))
      .resolves.toMatchObject({ success: false, error: expect.stringContaining('not accepted and enabled') });

    expect(prisma.whatsAppConnection.findUnique).not.toHaveBeenCalled();
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('classifies a server failure as uncertain instead of a definite rejection', async () => {
    const prisma = {
      providerEnvironmentReadiness: { findUnique: jest.fn().mockResolvedValue({ accepted: true, acceptanceVersion: 'meta-v1' }) },
      tenantProviderActivation: { findUnique: jest.fn().mockResolvedValue({ sendEnabled: true, acceptanceVersion: 'meta-v1' }) },
      whatsAppConnection: { findUnique: jest.fn().mockResolvedValue({ accessToken: 'token', phoneNumberId: 'phone-1' }) },
    };
    jest.spyOn(global, 'fetch').mockResolvedValue({ ok: false, status: 503, json: async () => ({ error: { message: 'temporary failure' } }) } as Response);
    const connector = new WhatsAppConnector(prisma as any);

    await expect(connector.sendMessage({ tenantId: 'tenant-1', to: '+15551234567', text: 'Hello' }))
      .resolves.toMatchObject({ success: false, deliveryStatus: 'UNKNOWN' });
  });

  it('classifies an accepted response without a provider message id as uncertain', async () => {
    const prisma = {
      providerEnvironmentReadiness: { findUnique: jest.fn().mockResolvedValue({ accepted: true, acceptanceVersion: 'meta-v1' }) },
      tenantProviderActivation: { findUnique: jest.fn().mockResolvedValue({ sendEnabled: true, acceptanceVersion: 'meta-v1' }) },
      whatsAppConnection: { findUnique: jest.fn().mockResolvedValue({ accessToken: 'token', phoneNumberId: 'phone-1' }) },
    };
    jest.spyOn(global, 'fetch').mockResolvedValue({ ok: true, status: 200, json: async () => ({ messages: [] }) } as Response);
    const connector = new WhatsAppConnector(prisma as any);

    await expect(connector.sendMessage({ tenantId: 'tenant-1', to: '+15551234567', text: 'Hello' }))
      .resolves.toMatchObject({ success: true, deliveryStatus: 'UNKNOWN' });
  });

  it('pauses the Meta connection and tenant capabilities when authorization is revoked', async () => {
    const transaction = {
      whatsAppConnection: { updateMany: jest.fn().mockResolvedValue({ count: 1 }) },
      tenantProviderActivation: { update: jest.fn().mockResolvedValue({}) },
      providerActivationAudit: { create: jest.fn().mockResolvedValue({}) },
    };
    const prisma = {
      providerEnvironmentReadiness: { findUnique: jest.fn().mockResolvedValue({ accepted: true, acceptanceVersion: 'meta-v1' }) },
      tenantProviderActivation: { findUnique: jest.fn().mockResolvedValue({ sendEnabled: true, syncEnabled: true, sequencesEnabled: false, acceptanceVersion: 'meta-v1', id: 'activation-1' }) },
      whatsAppConnection: { findUnique: jest.fn().mockResolvedValue({ accessToken: 'revoked-token', phoneNumberId: 'phone-1' }) },
      $transaction: jest.fn((callback) => callback(transaction)),
    };
    jest.spyOn(global, 'fetch').mockResolvedValue({ ok: false, status: 401, json: async () => ({ error: { message: 'Invalid OAuth access token' } }) } as Response);
    const connector = new WhatsAppConnector(prisma as any);

    await expect(connector.sendMessage({ tenantId: 'tenant-1', to: '+15551234567', text: 'Hello' }))
      .resolves.toMatchObject({ success: false, deliveryStatus: 'FAILED' });
    expect(transaction.whatsAppConnection.updateMany).toHaveBeenCalledWith(expect.objectContaining({ data: { active: false, accessToken: '' } }));
    expect(transaction.tenantProviderActivation.update).toHaveBeenCalledWith(expect.objectContaining({ data: { syncEnabled: false, sendEnabled: false, sequencesEnabled: false } }));
    expect(transaction.providerActivationAudit.create).toHaveBeenCalled();
  });

  it('parses Meta delivery status notifications independently from inbound messages', () => {
    const connector = new WhatsAppConnector({} as any);
    expect(connector.parseDeliveryStatuses({ entry: [{ changes: [{ value: { statuses: [{ id: 'wamid.1', status: 'delivered', timestamp: '1792670400' }] } }] }] }))
      .toMatchObject([{ messageId: 'wamid.1', status: 'delivered', timestamp: expect.any(Date) }]);
  });
});
