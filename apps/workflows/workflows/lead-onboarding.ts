import { proxyActivities } from '@temporalio/workflow';
import type * as activities from '../activities';

const { log, sendEmail } = proxyActivities<typeof activities>({
  startToCloseTimeout: '1 minute',
});

export interface LeadOnboardingInput {
  leadId: string;
  tenantId?: string;
  email?: string;
}

export async function leadOnboarding(input: LeadOnboardingInput): Promise<{ success: boolean }> {
  const { leadId, tenantId, email } = input;

  await log(`[leadOnboarding] Onboarding started for leadId=${leadId}`, { tenantId: tenantId ?? null });

  await sendEmail(
    {
      to: email ?? `lead-${leadId}@domain.com`,
      subject: 'Bem-vindo ao FlowForge!',
      body: `Olá! Estamos muito felizes em ter você conosco (lead ${leadId}). Em breve você receberá os próximos passos do seu onboarding.`,
    },
    tenantId,
  );

  await log(`[leadOnboarding] Onboarding completed for leadId=${leadId}`, { tenantId: tenantId ?? null });

  return { success: true };
}
