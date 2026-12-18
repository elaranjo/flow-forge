import { proxyActivities } from '@temporalio/workflow';
import type * as activities from '../activities';

const { log, sendEmail } = proxyActivities<typeof activities>({
  startToCloseTimeout: '1 minute',
});

export interface LeadWelcomeInput {
  leadId: string;
  email?: string;
  tenantId?: string;
}

export async function leadWelcomeSequence(input: LeadWelcomeInput) {
  await log(`Workflow started for leadId=${input.leadId}`, { tenantId: input.tenantId ?? null });

  await sendEmail(
    {
      to: input.email ?? `lead-${input.leadId}@domain.com`,
      subject: 'Welcome!',
      body: `Bem-vindo! Este é um email de boas-vindas para o lead ${input.leadId}.`,
    },
    input.tenantId,
  );

  return { success: true };
}
