import {
  assessLegacyStripeRemoteLink,
  type LegacyStripeLinkPlan,
  type LegacyStripeTenantLink,
  type RemoteLegacyCustomer,
  type RemoteLegacySubscription,
} from './legacy-link-plan';

export interface LegacyStripeCustomerRecord extends RemoteLegacyCustomer {
  id: string;
  metadata: Record<string, string>;
}

export interface LegacyStripeSubscriptionRecord extends RemoteLegacySubscription {
  id: string;
  metadata: Record<string, string>;
}

export interface LegacyStripeCanonicalLinkUpdate {
  tenantId: string;
  expectedCustomerId: string | null;
  expectedSubscriptionId: string | null;
  customerId: string;
  subscriptionId: string | null;
}

export interface LegacyStripeReconciliationAccess {
  retrieveCustomer(customerId: string): Promise<LegacyStripeCustomerRecord>;
  retrieveSubscription(subscriptionId: string): Promise<LegacyStripeSubscriptionRecord>;
  updateCustomerMetadata(customerId: string, metadata: Record<string, string>): Promise<void>;
  updateSubscriptionMetadata(subscriptionId: string, metadata: Record<string, string>): Promise<void>;
  updateCanonicalLinks(input: LegacyStripeCanonicalLinkUpdate): Promise<number>;
  readCanonicalLinks(tenantId: string): Promise<{ stripeCustomerId: string | null; stripeSubscriptionId: string | null } | null>;
}

export type LegacyStripeReconciliationResult =
  | { status: 'RECONCILED'; conflicts: [] }
  | { status: 'REVIEW'; conflicts: string[] };

/** Revalidate remote ownership immediately before idempotently applying canonical tenant links. */
export async function reconcileLegacyStripeLink(input: {
  tenant: LegacyStripeTenantLink;
  plan: LegacyStripeLinkPlan;
  expectedLivemode: boolean;
  access: LegacyStripeReconciliationAccess;
}): Promise<LegacyStripeReconciliationResult> {
  const { tenant, plan, expectedLivemode, access } = input;
  if (!plan.customerId || plan.conflicts.length) {
    return { status: 'REVIEW', conflicts: [...plan.conflicts, ...(!plan.customerId ? ['CUSTOMER_REQUIRED'] : [])] };
  }

  const customer = await access.retrieveCustomer(plan.customerId);
  const subscription = plan.subscriptionId
    ? await access.retrieveSubscription(plan.subscriptionId)
    : null;
  const conflicts = assessLegacyStripeRemoteLink(
    tenant,
    plan,
    customer,
    subscription,
    expectedLivemode,
  );
  if (conflicts.length) return { status: 'REVIEW', conflicts };

  if (!customer.tenantId) {
    await access.updateCustomerMetadata(customer.id, { ...customer.metadata, tenantId: tenant.id });
  }
  if (subscription && !subscription.tenantId) {
    await access.updateSubscriptionMetadata(subscription.id, { ...subscription.metadata, tenantId: tenant.id });
  }

  const updated = await access.updateCanonicalLinks({
    tenantId: tenant.id,
    expectedCustomerId: tenant.stripeCustomerId,
    expectedSubscriptionId: tenant.stripeSubscriptionId,
    customerId: plan.customerId,
    subscriptionId: plan.subscriptionId,
  });
  if (updated !== 1) {
    const current = await access.readCanonicalLinks(tenant.id);
    if (current?.stripeCustomerId !== plan.customerId || current?.stripeSubscriptionId !== plan.subscriptionId) {
      throw new Error(`Tenant ${tenant.id} changed during reconciliation; review required.`);
    }
  }

  return { status: 'RECONCILED', conflicts: [] };
}
