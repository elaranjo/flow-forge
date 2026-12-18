import type { ProviderEnvironment, SalesIntegrationProvider } from '@prisma/client';

export type ProviderCapability = 'syncEnabled' | 'sendEnabled' | 'sequencesEnabled';

export type ProviderDeliveryStatus = 'SENT' | 'FAILED' | 'UNKNOWN';

export function currentProviderEnvironment(): ProviderEnvironment | null {
  const configured = process.env.APP_ENV?.trim().toUpperCase();
  if (configured === 'STAGING' || configured === 'PRODUCTION' || configured === 'DEVELOPMENT') return configured;
  if (!configured && ['development', 'test'].includes(process.env.NODE_ENV ?? '')) return 'DEVELOPMENT';
  return null;
}

export async function isProviderCapabilityEnabled(
  prisma: any,
  tenantId: string,
  provider: SalesIntegrationProvider,
  capability: ProviderCapability,
): Promise<boolean> {
  const environment = currentProviderEnvironment();
  if (!environment || !prisma.providerEnvironmentReadiness?.findUnique || !prisma.tenantProviderActivation?.findUnique) return false;

  const [readiness, activation] = await Promise.all([
    prisma.providerEnvironmentReadiness.findUnique({
      where: { provider_environment: { provider, environment } },
      select: { accepted: true, acceptanceVersion: true },
    }),
    prisma.tenantProviderActivation.findUnique({
      where: { tenantId_provider: { tenantId, provider } },
      select: { syncEnabled: true, sendEnabled: true, sequencesEnabled: true, acceptanceVersion: true },
    }),
  ]);

  return readiness?.accepted === true
    && Boolean(readiness.acceptanceVersion)
    && activation?.[capability] === true
    && activation.acceptanceVersion === readiness.acceptanceVersion;
}

export async function pauseProviderAfterCredentialRevocation(
  prisma: any,
  tenantId: string,
  provider: SalesIntegrationProvider,
): Promise<void> {
  const activation = await prisma.tenantProviderActivation?.findUnique?.({
    where: { tenantId_provider: { tenantId, provider } },
  });

  const environment = currentProviderEnvironment();
  const afterState = { syncEnabled: false, sendEnabled: false, sequencesEnabled: false, reason: 'CREDENTIAL_REVOKED' };
  await prisma.$transaction(async (transaction: any) => {
    if (provider === 'META_WHATSAPP') {
      await transaction.whatsAppConnection.updateMany({
        where: { tenantId, active: true },
        data: { active: false, accessToken: '' },
      });
    } else if (provider === 'TWILIO_WHATSAPP') {
      await transaction.twilioWhatsAppConnection.updateMany({
        where: { tenantId, active: true },
        data: { active: false, authToken: null },
      });
    }
    if (!activation || (!activation.syncEnabled && !activation.sendEnabled && !activation.sequencesEnabled)) return;
    await transaction.tenantProviderActivation.update({
      where: { id: activation.id },
      data: { syncEnabled: false, sendEnabled: false, sequencesEnabled: false },
    });
    await transaction.providerActivationAudit.create({
      data: {
        tenantId,
        activationId: activation.id,
        actorUserId: `system:${provider.toLowerCase()}:credential-revoked`,
        provider,
        environment,
        beforeState: {
          syncEnabled: activation.syncEnabled,
          sendEnabled: activation.sendEnabled,
          sequencesEnabled: activation.sequencesEnabled,
        },
        afterState,
      },
    });
  });
}

export const SALES_INTEGRATION_PROVIDERS: readonly SalesIntegrationProvider[] = [
  'GMAIL',
  'MICROSOFT_365',
  'META_WHATSAPP',
  'TWILIO_WHATSAPP',
];

export const PROVIDER_ACTIVATION_CAPABILITIES: readonly ProviderCapability[] = [
  'syncEnabled',
  'sendEnabled',
  'sequencesEnabled',
];
