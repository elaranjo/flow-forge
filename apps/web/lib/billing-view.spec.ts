import assert from 'node:assert/strict';
import test from 'node:test';
import { getBillingFeedback, getSubscriptionStatusLabel } from './billing-view';

test('does not present a cancelled checkout as a subscribed plan', () => {
  assert.equal(getBillingFeedback({ checkoutReturn: 'cancelled', plan: 'ESSENTIAL' }), 'cancelled');
  assert.equal(getBillingFeedback({ checkoutReturn: 'cancelled', plan: 'PRO', subscriptionStatus: 'active' }), null);
});

test('keeps CRM unavailable while checkout return awaits Stripe confirmation', () => {
  assert.equal(getBillingFeedback({ checkoutReturn: 'success', plan: 'ESSENTIAL' }), 'confirmation-pending');
  assert.equal(getBillingFeedback({ checkoutReturn: 'success', plan: 'ESSENTIAL', pendingCheckout: 'OPEN' }), 'checkout-open');
});

test('confirms checkout only when the canonical tenant subscription is active', () => {
  assert.equal(getBillingFeedback({ checkoutReturn: 'success', plan: 'PRO', subscriptionStatus: 'active' }), 'confirmed');
  assert.equal(getBillingFeedback({ checkoutReturn: 'success', plan: 'PRO', subscriptionStatus: 'past_due' }), null);
});

test('distinguishes checkout creation from an open checkout session', () => {
  assert.equal(getBillingFeedback({ checkoutReturn: null, plan: 'ESSENTIAL', pendingCheckout: 'CREATING' }), 'checkout-creating');
  assert.equal(getBillingFeedback({ checkoutReturn: null, plan: 'ESSENTIAL', pendingCheckout: 'OPEN' }), 'checkout-open');
});

test('labels subscription states without exposing a paid entitlement for unresolved status', () => {
  assert.equal(getSubscriptionStatusLabel('active', 'ESSENTIAL'), 'Assinatura em reconciliação, acesso CRM indisponível');
  assert.equal(getSubscriptionStatusLabel('past_due', 'PRO'), 'Pagamento pendente, acesso CRM suspenso');
  assert.equal(getSubscriptionStatusLabel('unknown', 'ESSENTIAL'), 'Estado da assinatura em reconciliação');
  assert.equal(getSubscriptionStatusLabel(null, 'ESSENTIAL'), 'Sem assinatura confirmada');
});
