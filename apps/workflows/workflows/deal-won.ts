import { proxyActivities } from '@temporalio/workflow';
import type * as activities from '../activities';

const { log, sendNotification, createTask } = proxyActivities<typeof activities>({
  startToCloseTimeout: '1 minute',
});

export interface DealWonInput {
  dealId: string;
  dealName: string;
  tenantId?: string;
  ownerEmail?: string;
  amount?: number;
}

export async function dealWonNotification(input: DealWonInput): Promise<{ success: boolean }> {
  const { dealId, dealName, tenantId, ownerEmail, amount } = input;

  await log(`[dealWon] Deal won: ${dealName} (${dealId})`, { tenantId: tenantId ?? null });

  await sendNotification(
    {
      type: 'DEAL_WON',
      title: `Deal fechado: ${dealName}`,
      message: `O deal ${dealName} foi marcado como ganho${amount ? ` no valor de $${amount}` : ''}.`,
      channel: 'inbox',
      priority: 'high',
      recipients: ownerEmail ? [ownerEmail] : undefined,
    },
    tenantId,
  );

  await createTask(
    {
      title: `Follow-up pós-venda: ${dealName}`,
      description: `Realizar follow-up do deal ${dealName} (${dealId}) para garantir onboarding e satisfação.`,
      status: 'TODO',
      assignee: ownerEmail,
      dealId,
    },
    tenantId,
  );

  await log(`[dealWon] Notification and follow-up task created for ${dealName}`, {
    tenantId: tenantId ?? null,
  });

  return { success: true };
}
