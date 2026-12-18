import { TwilioWhatsAppConnector } from './twilio-whatsapp.connector';

describe('TwilioWhatsAppConnector provider activation gate', () => {
  afterEach(() => jest.restoreAllMocks());

  it('does not call Twilio when tenant sending is not activated for the accepted environment', async () => {
    const prisma = {
      providerEnvironmentReadiness: { findUnique: jest.fn().mockResolvedValue({ accepted: true, acceptanceVersion: 'twilio-v1' }) },
      tenantProviderActivation: { findUnique: jest.fn().mockResolvedValue({ sendEnabled: false, acceptanceVersion: 'twilio-v1' }) },
      twilioWhatsAppConnection: { findUnique: jest.fn() },
    };
    const fetchSpy = jest.spyOn(global, 'fetch');
    const connector = new TwilioWhatsAppConnector(prisma as any, { get: jest.fn() } as any);

    await expect(connector.sendMessage({ tenantId: 'tenant-1', to: '+15551234567', text: 'Hello' }))
      .resolves.toMatchObject({ success: false, error: expect.stringContaining('not accepted and enabled') });

    expect(prisma.twilioWhatsAppConnection.findUnique).not.toHaveBeenCalled();
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('classifies a network timeout as uncertain instead of a definite rejection', async () => {
    const prisma = {
      providerEnvironmentReadiness: { findUnique: jest.fn().mockResolvedValue({ accepted: true, acceptanceVersion: 'twilio-v1' }) },
      tenantProviderActivation: { findUnique: jest.fn().mockResolvedValue({ sendEnabled: true, acceptanceVersion: 'twilio-v1' }) },
      twilioWhatsAppConnection: { findUnique: jest.fn().mockResolvedValue({ accountSid: 'AC1', authToken: 'token', fromNumber: '+15550000000' }) },
    };
    jest.spyOn(global, 'fetch').mockRejectedValue(new Error('socket timeout'));
    const connector = new TwilioWhatsAppConnector(prisma as any, { get: jest.fn() } as any);

    await expect(connector.sendMessage({ tenantId: 'tenant-1', to: '+15551234567', text: 'Hello' }))
      .resolves.toMatchObject({ success: false, deliveryStatus: 'UNKNOWN' });
  });

  it('registers a tenant-scoped status callback on Twilio sends when API_URL is configured', async () => {
    const prisma = {
      providerEnvironmentReadiness: { findUnique: jest.fn().mockResolvedValue({ accepted: true, acceptanceVersion: 'twilio-v1' }) },
      tenantProviderActivation: { findUnique: jest.fn().mockResolvedValue({ sendEnabled: true, acceptanceVersion: 'twilio-v1' }) },
      twilioWhatsAppConnection: { findUnique: jest.fn().mockResolvedValue({ accountSid: 'AC1', authToken: 'token', fromNumber: '+15550000000' }) },
    };
    const fetchSpy = jest.spyOn(global, 'fetch').mockResolvedValue({ ok: true, status: 201, json: async () => ({ sid: 'SM123' }) } as Response);
    const connector = new TwilioWhatsAppConnector(prisma as any, { get: jest.fn((key: string) => key === 'API_URL' ? 'https://api.example.test/' : undefined) } as any);

    await expect(connector.sendMessage({ tenantId: 'tenant-1', to: '+15551234567', text: 'Hello' }))
      .resolves.toMatchObject({ success: true, deliveryStatus: 'SENT', messageSid: 'SM123' });
    const body = String(fetchSpy.mock.calls[0]?.[1]?.body);
    expect(new URLSearchParams(body).get('StatusCallback')).toBe('https://api.example.test/webhooks/twilio/whatsapp/tenant-1');
  });

  it('classifies an accepted response without a provider message sid as uncertain', async () => {
    const prisma = {
      providerEnvironmentReadiness: { findUnique: jest.fn().mockResolvedValue({ accepted: true, acceptanceVersion: 'twilio-v1' }) },
      tenantProviderActivation: { findUnique: jest.fn().mockResolvedValue({ sendEnabled: true, acceptanceVersion: 'twilio-v1' }) },
      twilioWhatsAppConnection: { findUnique: jest.fn().mockResolvedValue({ accountSid: 'AC1', authToken: 'token', fromNumber: '+15550000000' }) },
    };
    jest.spyOn(global, 'fetch').mockResolvedValue({ ok: true, status: 201, json: async () => ({}) } as Response);
    const connector = new TwilioWhatsAppConnector(prisma as any, { get: jest.fn() } as any);

    await expect(connector.sendMessage({ tenantId: 'tenant-1', to: '+15551234567', text: 'Hello' }))
      .resolves.toMatchObject({ success: true, deliveryStatus: 'UNKNOWN' });
  });

  it('pauses the Twilio connection and tenant capabilities when authorization is revoked', async () => {
    const transaction = {
      twilioWhatsAppConnection: { updateMany: jest.fn().mockResolvedValue({ count: 1 }) },
      tenantProviderActivation: { update: jest.fn().mockResolvedValue({}) },
      providerActivationAudit: { create: jest.fn().mockResolvedValue({}) },
    };
    const prisma = {
      providerEnvironmentReadiness: { findUnique: jest.fn().mockResolvedValue({ accepted: true, acceptanceVersion: 'twilio-v1' }) },
      tenantProviderActivation: { findUnique: jest.fn().mockResolvedValue({ sendEnabled: true, syncEnabled: true, sequencesEnabled: false, acceptanceVersion: 'twilio-v1', id: 'activation-1' }) },
      twilioWhatsAppConnection: { findUnique: jest.fn().mockResolvedValue({ accountSid: 'AC1', authToken: 'revoked-token', fromNumber: '+15550000000' }) },
      $transaction: jest.fn((callback) => callback(transaction)),
    };
    jest.spyOn(global, 'fetch').mockResolvedValue({ ok: false, status: 401, json: async () => ({ message: 'Authenticate' }) } as Response);
    const connector = new TwilioWhatsAppConnector(prisma as any, { get: jest.fn() } as any);

    await expect(connector.sendMessage({ tenantId: 'tenant-1', to: '+15551234567', text: 'Hello' }))
      .resolves.toMatchObject({ success: false, deliveryStatus: 'FAILED' });
    expect(transaction.twilioWhatsAppConnection.updateMany).toHaveBeenCalledWith(expect.objectContaining({ data: { active: false, authToken: null } }));
    expect(transaction.tenantProviderActivation.update).toHaveBeenCalledWith(expect.objectContaining({ data: { syncEnabled: false, sendEnabled: false, sequencesEnabled: false } }));
    expect(transaction.providerActivationAudit.create).toHaveBeenCalled();
  });
});
