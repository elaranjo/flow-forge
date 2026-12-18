export interface LegacyStripeUserLink {
  id: string;
  stripeCustomerId: string | null;
  stripeSubscriptionId: string | null;
}

export interface LegacyStripeTenantLink {
  id: string;
  stripeCustomerId: string | null;
  stripeSubscriptionId: string | null;
  users: LegacyStripeUserLink[];
}

export interface LegacyStripeLinkPlan {
  tenantId: string;
  customerId: string | null;
  subscriptionId: string | null;
  customerOwnerUserIds: string[];
  conflicts: string[];
}

export interface RemoteLegacyCustomer {
  deleted: boolean;
  livemode: boolean;
  tenantId: string | null;
  userId: string | null;
}

export interface RemoteLegacySubscription {
  customerId: string;
  livemode: boolean;
  tenantId: string | null;
}

export function assessLegacyStripeRemoteLink(
  tenant: LegacyStripeTenantLink,
  plan: LegacyStripeLinkPlan,
  customer: RemoteLegacyCustomer,
  subscription: RemoteLegacySubscription | null,
  expectedLivemode: boolean,
): string[] {
  const conflicts: string[] = [];
  if (customer.deleted || customer.livemode !== expectedLivemode) {
    conflicts.push('CUSTOMER_MISSING_OR_WRONG_ENVIRONMENT');
  }
  if (customer.tenantId && customer.tenantId !== tenant.id) {
    conflicts.push('CUSTOMER_TENANT_METADATA_MISMATCH');
  }
  if (customer.userId && !tenant.users.some((user) => user.id === customer.userId)) {
    conflicts.push('CUSTOMER_USER_METADATA_MISMATCH');
  }
  if (!customer.tenantId && !customer.userId) {
    conflicts.push('CUSTOMER_HAS_NO_TENANT_PROOF');
  }
  if (customer.userId && !plan.customerOwnerUserIds.includes(customer.userId) && tenant.stripeCustomerId !== plan.customerId) {
    conflicts.push('CUSTOMER_USER_NOT_LINKED');
  }
  if (plan.subscriptionId) {
    if (!subscription || subscription.customerId !== plan.customerId || subscription.livemode !== expectedLivemode) {
      conflicts.push('SUBSCRIPTION_CUSTOMER_OR_ENVIRONMENT_MISMATCH');
    }
    if (subscription?.tenantId && subscription.tenantId !== tenant.id) {
      conflicts.push('SUBSCRIPTION_TENANT_METADATA_MISMATCH');
    }
  }
  return conflicts;
}

export function planLegacyStripeLink(tenant: LegacyStripeTenantLink): LegacyStripeLinkPlan {
  const customers = new Set([
    tenant.stripeCustomerId,
    ...tenant.users.map((user) => user.stripeCustomerId),
  ].filter((value): value is string => Boolean(value)));
  const subscriptions = new Set([
    tenant.stripeSubscriptionId,
    ...tenant.users.map((user) => user.stripeSubscriptionId),
  ].filter((value): value is string => Boolean(value)));
  const customerId = customers.size === 1 ? [...customers][0] : null;
  const subscriptionId = subscriptions.size === 1 ? [...subscriptions][0] : null;
  const conflicts: string[] = [];

  if (customers.size > 1) conflicts.push('MULTIPLE_CUSTOMERS');
  if (subscriptions.size > 1) conflicts.push('MULTIPLE_SUBSCRIPTIONS');
  if (subscriptions.size > 0 && customers.size === 0) conflicts.push('SUBSCRIPTION_WITHOUT_CUSTOMER');
  if (tenant.stripeCustomerId && customerId && tenant.stripeCustomerId !== customerId) conflicts.push('CANONICAL_CUSTOMER_MISMATCH');
  if (tenant.stripeSubscriptionId && subscriptionId && tenant.stripeSubscriptionId !== subscriptionId) conflicts.push('CANONICAL_SUBSCRIPTION_MISMATCH');

  return {
    tenantId: tenant.id,
    customerId,
    subscriptionId,
    customerOwnerUserIds: customerId
      ? tenant.users.filter((user) => user.stripeCustomerId === customerId).map((user) => user.id)
      : [],
    conflicts,
  };
}
