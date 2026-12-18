import { assessLegacyStripeRemoteLink, planLegacyStripeLink } from './legacy-link-plan';

describe('planLegacyStripeLink', () => {
  it('collects a single user-owned customer and subscription without using email', () => {
    expect(planLegacyStripeLink({
      id: 'tenant-1', stripeCustomerId: null, stripeSubscriptionId: null,
      users: [
        { id: 'user-1', stripeCustomerId: 'cus_1', stripeSubscriptionId: 'sub_1' },
        { id: 'user-2', stripeCustomerId: null, stripeSubscriptionId: null },
      ],
    })).toEqual({
      tenantId: 'tenant-1', customerId: 'cus_1', subscriptionId: 'sub_1',
      customerOwnerUserIds: ['user-1'], conflicts: [],
    });
  });

  it('is unchanged when the canonical tenant already matches the legacy user', () => {
    expect(planLegacyStripeLink({
      id: 'tenant-1', stripeCustomerId: 'cus_1', stripeSubscriptionId: 'sub_1',
      users: [{ id: 'user-1', stripeCustomerId: 'cus_1', stripeSubscriptionId: 'sub_1' }],
    }).conflicts).toEqual([]);
  });

  it('requires manual review of divergent customers or subscriptions', () => {
    const plan = planLegacyStripeLink({
      id: 'tenant-1', stripeCustomerId: 'cus_1', stripeSubscriptionId: 'sub_1',
      users: [{ id: 'user-1', stripeCustomerId: 'cus_2', stripeSubscriptionId: 'sub_2' }],
    });
    expect(plan.customerId).toBeNull();
    expect(plan.subscriptionId).toBeNull();
    expect(plan.conflicts).toEqual(expect.arrayContaining(['MULTIPLE_CUSTOMERS', 'MULTIPLE_SUBSCRIPTIONS']));
  });

  it('rejects a subscription without an attributable customer', () => {
    const plan = planLegacyStripeLink({
      id: 'tenant-1', stripeCustomerId: null, stripeSubscriptionId: null,
      users: [{ id: 'user-1', stripeCustomerId: null, stripeSubscriptionId: 'sub_1' }],
    });
    expect(plan.conflicts).toContain('SUBSCRIPTION_WITHOUT_CUSTOMER');
  });
});

describe('assessLegacyStripeRemoteLink', () => {
  const tenant = {
    id: 'tenant-1', stripeCustomerId: null, stripeSubscriptionId: null,
    users: [{ id: 'user-1', stripeCustomerId: 'cus_1', stripeSubscriptionId: 'sub_1' }],
  };
  const plan = planLegacyStripeLink(tenant);

  it('accepts a legacy user-owned link with missing subscription metadata for backfill', () => {
    expect(assessLegacyStripeRemoteLink(tenant, plan, {
      deleted: false, livemode: false, tenantId: null, userId: 'user-1',
    }, {
      customerId: 'cus_1', livemode: false, tenantId: null,
    }, false)).toEqual([]);
  });

  it('rejects a subscription linked to another customer or tenant', () => {
    expect(assessLegacyStripeRemoteLink(tenant, plan, {
      deleted: false, livemode: false, tenantId: null, userId: 'user-1',
    }, {
      customerId: 'cus_other', livemode: false, tenantId: 'tenant-other',
    }, false)).toEqual(expect.arrayContaining([
      'SUBSCRIPTION_CUSTOMER_OR_ENVIRONMENT_MISMATCH',
      'SUBSCRIPTION_TENANT_METADATA_MISMATCH',
    ]));
  });

  it('rejects a customer without stable tenant or user proof', () => {
    expect(assessLegacyStripeRemoteLink(tenant, plan, {
      deleted: false, livemode: false, tenantId: null, userId: null,
    }, {
      customerId: 'cus_1', livemode: false, tenantId: null,
    }, false)).toContain('CUSTOMER_HAS_NO_TENANT_PROOF');
  });

  it('rejects test/live mismatches before a metadata backfill', () => {
    expect(assessLegacyStripeRemoteLink(tenant, plan, {
      deleted: false, livemode: true, tenantId: null, userId: 'user-1',
    }, {
      customerId: 'cus_1', livemode: false, tenantId: null,
    }, false)).toContain('CUSTOMER_MISSING_OR_WRONG_ENVIRONMENT');
  });
});
