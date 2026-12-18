export type CheckoutReturnState = 'success' | 'cancelled' | null;
export type CheckoutAttemptState = 'CREATING' | 'OPEN' | string | null | undefined;

export interface BillingFeedbackInput {
  checkoutReturn: CheckoutReturnState;
  plan: string;
  subscriptionStatus?: string | null;
  pendingCheckout?: CheckoutAttemptState;
}

export type BillingFeedback = 'cancelled' | 'confirmation-pending' | 'confirmed' | 'checkout-creating' | 'checkout-open' | null;

const statusLabels: Record<string, string> = {
  active: 'Ativa',
  trialing: 'Em teste, sem acesso CRM até aprovação da política',
  past_due: 'Pagamento pendente, acesso CRM suspenso',
  unpaid: 'Pagamento não realizado, acesso CRM suspenso',
  canceled: 'Cancelada, acesso CRM suspenso',
  incomplete: 'Pagamento inicial pendente',
  incomplete_expired: 'Pagamento inicial expirado',
  paused: 'Pausada, acesso CRM suspenso',
};

export function getSubscriptionStatusLabel(subscriptionStatus: string | null | undefined, plan: string): string {
  if (subscriptionStatus === 'active' && plan === 'ESSENTIAL') return 'Assinatura em reconciliação, acesso CRM indisponível';
  if (!subscriptionStatus) return 'Sem assinatura confirmada';
  return statusLabels[subscriptionStatus] ?? 'Estado da assinatura em reconciliação';
}

export function getBillingFeedback(input: BillingFeedbackInput): BillingFeedback {
  if (input.checkoutReturn === 'cancelled' && input.plan === 'ESSENTIAL') return 'cancelled';
  if (input.checkoutReturn === 'success' && input.plan === 'ESSENTIAL' && !input.pendingCheckout) return 'confirmation-pending';
  if (input.checkoutReturn === 'success' && input.plan !== 'ESSENTIAL' && input.subscriptionStatus === 'active') return 'confirmed';
  if (input.pendingCheckout && input.plan === 'ESSENTIAL') {
    return input.pendingCheckout === 'CREATING' ? 'checkout-creating' : 'checkout-open';
  }
  return null;
}
