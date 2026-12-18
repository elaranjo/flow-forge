import { planLegacyStripeLink } from './legacy-link-plan';
import {
  reconcileLegacyStripeLink,
  type LegacyStripeReconciliationAccess,
} from './legacy-link-reconciliation';

describe('reconcileLegacyStripeLink', () => {
  const tenant = {
    id: 'tenant-1',
    stripeCustomerId: null as string | null,
    stripeSubscriptionId: null as string | null,
    users: [{ id: 'user-1', stripeCustomerId: 'cus_1', stripeSubscriptionId: 'sub_1' }],
  };

  function createAccess() {
    const customer = {
      id: 'cus_1',
      deleted: false,
      livemode: false,
      tenantId: null as string | null,
      userId: 'user-1',
      metadata: { userId: 'user-1', legacyTag: 'preserve-me' } as Record<string, string>,
    };
    const subscription = {
      id: 'sub_1',
      customerId: 'cus_1',
      livemode: false,
      tenantId: null as string | null,
      metadata: { legacyTag: 'preserve-me' },
    };
    const canonical = { stripeCustomerId: null as string | null, stripeSubscriptionId: null as string | null };
    const access: LegacyStripeReconciliationAccess = {
      retrieveCustomer: jest.fn(async () => customer),
      retrieveSubscription: jest.fn(async () => subscription),
      updateCustomerMetadata: jest.fn(async (_id, metadata) => {
        Object.assign(customer.metadata, metadata);
        customer.tenantId = metadata.tenantId ?? null;
      }),
      updateSubscriptionMetadata: jest.fn(async (_id, metadata) => {
        Object.assign(subscription.metadata, metadata);
        subscription.tenantId = metadata.tenantId ?? null;
      }),
      updateCanonicalLinks: jest.fn(async (input) => {
        if (canonical.stripeCustomerId !== input.expectedCustomerId || canonical.stripeSubscriptionId !== input.expectedSubscriptionId) return 0;
        canonical.stripeCustomerId = input.customerId;
        canonical.stripeSubscriptionId = input.subscriptionId;
        return 1;
      }),
      readCanonicalLinks: jest.fn(async () => canonical),
    };
    return { access, customer, subscription, canonical };
  }

  it('is idempotent across repeated apply passes and preserves existing Stripe metadata', async () => {
    const state = createAccess();
    const firstPlan = planLegacyStripeLink(tenant);
    const first = await reconcileLegacyStripeLink({ tenant, plan: firstPlan, expectedLivemode: false, access: state.access });

    expect(first).toEqual({ status: 'RECONCILED', conflicts: [] });
    expect(state.canonical).toEqual({ stripeCustomerId: 'cus_1', stripeSubscriptionId: 'sub_1' });
    expect(state.customer.metadata).toEqual({ userId: 'user-1', legacyTag: 'preserve-me', tenantId: 'tenant-1' });
    expect(state.subscription.metadata).toEqual({ legacyTag: 'preserve-me', tenantId: 'tenant-1' });

    const secondTenant = { ...tenant, ...state.canonical };
    const secondPlan = planLegacyStripeLink(secondTenant);
    const second = await reconcileLegacyStripeLink({ tenant: secondTenant, plan: secondPlan, expectedLivemode: false, access: state.access });

    expect(second).toEqual({ status: 'RECONCILED', conflicts: [] });
    expect(state.access.updateCustomerMetadata).toHaveBeenCalledTimes(1);
    expect(state.access.updateSubscriptionMetadata).toHaveBeenCalledTimes(1);
    expect(state.access.updateCanonicalLinks).toHaveBeenCalledTimes(2);
  });

  it('blocks conflicting remote tenant metadata before any mutation', async () => {
    const state = createAccess();
    state.customer.tenantId = 'tenant-other';
    state.customer.metadata.tenantId = 'tenant-other';
    const plan = planLegacyStripeLink(tenant);

    const result = await reconcileLegacyStripeLink({ tenant, plan, expectedLivemode: false, access: state.access });

    expect(result).toEqual({ status: 'REVIEW', conflicts: ['CUSTOMER_TENANT_METADATA_MISMATCH'] });
    expect(state.access.updateCustomerMetadata).not.toHaveBeenCalled();
    expect(state.access.updateSubscriptionMetadata).not.toHaveBeenCalled();
    expect(state.access.updateCanonicalLinks).not.toHaveBeenCalled();
  });

  it('fails for manual review if the canonical tenant changes concurrently', async () => {
    const state = createAccess();
    state.access.updateCanonicalLinks = jest.fn().mockResolvedValue(0);
    state.access.readCanonicalLinks = jest.fn().mockResolvedValue({ stripeCustomerId: 'cus_other', stripeSubscriptionId: null });
    const plan = planLegacyStripeLink(tenant);

    await expect(reconcileLegacyStripeLink({ tenant, plan, expectedLivemode: false, access: state.access }))
      .rejects.toThrow('changed during reconciliation; review required');
  });
});
