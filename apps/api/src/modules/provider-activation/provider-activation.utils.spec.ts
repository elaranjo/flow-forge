import { currentProviderEnvironment, isProviderCapabilityEnabled, pauseProviderAfterCredentialRevocation } from './provider-activation.utils';

describe('provider activation runtime gates', () => {
  const originalEnv = { ...process.env };
  afterEach(() => { process.env = { ...originalEnv }; });

  it('uses the explicit application environment and fails closed in production without one', () => {
    process.env.APP_ENV = 'staging';
    expect(currentProviderEnvironment()).toBe('STAGING');
    delete process.env.APP_ENV;
    process.env.NODE_ENV = 'production';
    expect(currentProviderEnvironment()).toBeNull();
  });

  it('requires both accepted environment readiness and a tenant flag at the same acceptance version', async () => {
    process.env.APP_ENV = 'staging';
    const prisma = {
      providerEnvironmentReadiness: { findUnique: jest.fn().mockResolvedValue({ accepted: true, acceptanceVersion: 'v2' }) },
      tenantProviderActivation: { findUnique: jest.fn().mockResolvedValue({ sendEnabled: true, acceptanceVersion: 'v1' }) },
    };

    await expect(isProviderCapabilityEnabled(prisma, 'tenant-1', 'GMAIL', 'sendEnabled')).resolves.toBe(false);
    expect(prisma.providerEnvironmentReadiness.findUnique).toHaveBeenCalledWith({
      where: { provider_environment: { provider: 'GMAIL', environment: 'STAGING' } },
      select: { accepted: true, acceptanceVersion: true },
    });

    prisma.tenantProviderActivation.findUnique.mockResolvedValue({ sendEnabled: true, acceptanceVersion: 'v2' });
    await expect(isProviderCapabilityEnabled(prisma, 'tenant-1', 'GMAIL', 'sendEnabled')).resolves.toBe(true);
  });

  it('blocks activation when environment readiness or activation storage is unavailable', async () => {
    process.env.NODE_ENV = 'production';
    delete process.env.APP_ENV;
    await expect(isProviderCapabilityEnabled({}, 'tenant-1', 'GMAIL', 'sendEnabled')).resolves.toBe(false);
  });

  it('clears revoked Meta credentials, pauses tenant capabilities, and audits the system action atomically', async () => {
    const transaction = {
      whatsAppConnection: { updateMany: jest.fn().mockResolvedValue({ count: 1 }) },
      tenantProviderActivation: { update: jest.fn().mockResolvedValue({}) },
      providerActivationAudit: { create: jest.fn().mockResolvedValue({}) },
    };
    const prisma = {
      tenantProviderActivation: { findUnique: jest.fn().mockResolvedValue({ id: 'activation-1', syncEnabled: true, sendEnabled: true, sequencesEnabled: false }) },
      $transaction: jest.fn((callback) => callback(transaction)),
    };

    await pauseProviderAfterCredentialRevocation(prisma, 'tenant-1', 'META_WHATSAPP');

    expect(transaction.whatsAppConnection.updateMany).toHaveBeenCalledWith({ where: { tenantId: 'tenant-1', active: true }, data: { active: false, accessToken: '' } });
    expect(transaction.tenantProviderActivation.update).toHaveBeenCalledWith({ where: { id: 'activation-1' }, data: { syncEnabled: false, sendEnabled: false, sequencesEnabled: false } });
    expect(transaction.providerActivationAudit.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ actorUserId: 'system:meta_whatsapp:credential-revoked', afterState: expect.objectContaining({ reason: 'CREDENTIAL_REVOKED' }) }) }));
  });
});
