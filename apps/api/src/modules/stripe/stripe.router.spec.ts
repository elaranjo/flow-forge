import { StripeRouter } from './stripe.router';
import { TRPCError } from '@trpc/server';
import { t } from '../../trpc/trpc';
import { StripeOfferUnavailableError } from '../../stripe/stripe.service';

describe('StripeRouter', () => {
  let stripeRouter: StripeRouter;
  let mockStripeService: any;
  let mockConfigService: any;
  let mockPrisma: any;

  beforeEach(() => {
    mockStripeService = {
      assertOfferPrice: jest.fn(),
      createTenantCheckoutSession: jest.fn(),
      createBillingPortalSession: jest.fn(),
    };

    mockConfigService = {
      get: jest.fn((key: string) => ({
        APP_ENV: 'development',
        STRIPE_SELF_SERVICE_ENABLED: 'true',
        STRIPE_STAGING_TEST_CHECKOUT_ENABLED: 'false',
        STRIPE_MODE: 'test',
        STRIPE_CATALOG_VERSION: '2026-10-approved',
        STRIPE_SUCCESS_URL: 'https://flowforge.com/success',
        STRIPE_CANCEL_URL: 'https://flowforge.com/cancel',
      })[key] ?? null),
    };

    mockPrisma = {
      tenant: {
        findUnique: jest.fn(),
      },
      billingOffer: {
        findUnique: jest.fn(),
        findMany: jest.fn(),
      },
      billingCheckoutAttempt: {
        findFirst: jest.fn(),
      },
    };

    stripeRouter = new StripeRouter(
      mockStripeService,
      mockConfigService,
      mockPrisma,
    );
  });

  const createCaller = (ctx: any) => {
    const router = stripeRouter.createRouter();
    return t.createCallerFactory(router)(ctx);
  };

  describe('createCheckoutSession', () => {
    it('should throw UNAUTHORIZED when no user in context', async () => {
      const caller = createCaller({ user: null } as any);

      await expect(
        caller.createCheckoutSession({ offerCode: 'pro-monthly' }),
      ).rejects.toThrow(TRPCError);
    });

    it('should create checkout session with success and cancel urls', async () => {
      mockPrisma.billingOffer.findUnique.mockResolvedValue({
        code: 'pro-monthly', displayName: 'Pro', catalogVersion: '2026-10-approved', stripePriceId: 'price_premium',
        stripeCouponId: null, trialPeriodDays: 0, firstInvoiceDiscountAmount: 0,
        billingInterval: 'month', billingIntervalCount: 1, plan: 'PRO',
        enabled: true, approvedAt: new Date(), approvalReference: 'approval-123',
      });

      mockStripeService.createTenantCheckoutSession.mockResolvedValue({
        url: 'https://checkout.stripe.com/pay/cs_test_123',
      });

      const caller = createCaller({
        user: { id: 'user-1', role: 'ADMIN', tenantId: 'tenant-1' },
        tenant: { id: 'tenant-1' },
      } as any);

      const res = await caller.createCheckoutSession({ offerCode: 'pro-monthly' });

      expect(res.url).toBe('https://checkout.stripe.com/pay/cs_test_123');
      expect(mockStripeService.assertOfferPrice).toHaveBeenCalledWith(expect.objectContaining({ stripePriceId: 'price_premium' }), 'test');
      expect(mockStripeService.createTenantCheckoutSession).toHaveBeenCalledWith(
        'tenant-1',
        'user-1',
        expect.objectContaining({ code: 'pro-monthly', stripePriceId: 'price_premium' }),
        'https://flowforge.com/success',
        'https://flowforge.com/cancel?checkout=cancelled',
      );
    });

    it('rejects arbitrary price and user identifiers', async () => {
      const caller = createCaller({
        user: { id: 'user-1', role: 'ADMIN', tenantId: 'tenant-1' },
        tenant: { id: 'tenant-1' },
      } as any);
      await expect(caller.createCheckoutSession({ offerCode: 'unknown-offer' })).rejects.toThrow('Offer is unavailable');
      await expect(caller.createCheckoutSession({ priceId: 'price_unknown' } as any)).rejects.toThrow();
      await expect(caller.createCheckoutSession({ offerCode: 'pro-monthly', userId: 'other-user' } as any)).rejects.toThrow();
      expect(mockStripeService.createTenantCheckoutSession).not.toHaveBeenCalled();
    });

    it('keeps checkout closed when the environment-specific enablement is missing', async () => {
      mockConfigService.get.mockReturnValue(null);
      const caller = createCaller({
        user: { id: 'user-1', role: 'ADMIN', tenantId: 'tenant-1' },
        tenant: { id: 'tenant-1' },
      } as any);
      await expect(caller.createCheckoutSession({ offerCode: 'pro-monthly' })).rejects.toThrow('contratação ainda não está disponível');
      expect(mockStripeService.createTenantCheckoutSession).not.toHaveBeenCalled();
    });

    it('allows only an explicitly enabled Stripe test checkout in staging', async () => {
      mockConfigService.get.mockImplementation((key: string) => ({
        APP_ENV: 'staging',
        STRIPE_SELF_SERVICE_ENABLED: 'false',
        STRIPE_STAGING_TEST_CHECKOUT_ENABLED: 'true',
        STRIPE_MODE: 'test',
        STRIPE_CATALOG_VERSION: 'staging-test-2026-10',
        STRIPE_SUCCESS_URL: 'https://staging.flowforge.com/success',
        STRIPE_CANCEL_URL: 'https://staging.flowforge.com/cancel',
      })[key] ?? null);
      mockPrisma.billingOffer.findUnique.mockResolvedValue({
        code: 'pro-monthly', stripePriceId: 'price_test', plan: 'PRO',
        enabled: true, approvedAt: new Date(), approvalReference: 'staging-test-catalog',
      });
      mockStripeService.createTenantCheckoutSession.mockResolvedValue({ url: 'https://checkout.stripe.com/pay/cs_test' });
      const caller = createCaller({
        user: { id: 'user-1', role: 'ADMIN', tenantId: 'tenant-1' },
        tenant: { id: 'tenant-1' },
      } as any);

      await expect(caller.createCheckoutSession({ offerCode: 'pro-monthly' })).resolves.toEqual({
        url: 'https://checkout.stripe.com/pay/cs_test',
      });
      expect(mockStripeService.assertOfferPrice).toHaveBeenCalledWith(expect.objectContaining({ stripePriceId: 'price_test' }), 'test');
    });

    it('never allows a live Stripe catalog in staging, even when the staging test flag is enabled', async () => {
      mockConfigService.get.mockImplementation((key: string) => ({
        APP_ENV: 'staging',
        STRIPE_SELF_SERVICE_ENABLED: 'true',
        STRIPE_STAGING_TEST_CHECKOUT_ENABLED: 'true',
        STRIPE_MODE: 'live',
        STRIPE_CATALOG_VERSION: 'staging-test-2026-10',
      })[key] ?? null);
      const caller = createCaller({
        user: { id: 'user-1', role: 'ADMIN', tenantId: 'tenant-1' },
        tenant: { id: 'tenant-1' },
      } as any);

      await expect(caller.createCheckoutSession({ offerCode: 'pro-monthly' })).rejects.toThrow('contratação ainda não está disponível');
      expect(mockPrisma.billingOffer.findUnique).not.toHaveBeenCalled();
      expect(mockStripeService.createTenantCheckoutSession).not.toHaveBeenCalled();
    });

    it('never allows test-mode checkout to activate a production catalog', async () => {
      mockConfigService.get.mockImplementation((key: string) => ({
        APP_ENV: 'production',
        STRIPE_SELF_SERVICE_ENABLED: 'true',
        STRIPE_STAGING_TEST_CHECKOUT_ENABLED: 'true',
        STRIPE_MODE: 'test',
        STRIPE_CATALOG_VERSION: 'staging-test-2026-10',
      })[key] ?? null);
      const caller = createCaller({
        user: { id: 'user-1', role: 'ADMIN', tenantId: 'tenant-1' },
        tenant: { id: 'tenant-1' },
      } as any);

      await expect(caller.createCheckoutSession({ offerCode: 'pro-monthly' })).rejects.toThrow('contratação ainda não está disponível');
      expect(mockPrisma.billingOffer.findUnique).not.toHaveBeenCalled();
      expect(mockStripeService.createTenantCheckoutSession).not.toHaveBeenCalled();
    });

    it('rejects a member and a mismatched tenant', async () => {
      const member = createCaller({ user: { id: 'user-1', role: 'MEMBER', tenantId: 'tenant-1' }, tenant: { id: 'tenant-1' } } as any);
      await expect(member.createCheckoutSession({ offerCode: 'pro-monthly' })).rejects.toThrow('Tenant billing administrator required');
      const otherTenant = createCaller({ user: { id: 'user-1', role: 'ADMIN', tenantId: 'tenant-2' }, tenant: { id: 'tenant-1' } } as any);
      await expect(otherTenant.createCheckoutSession({ offerCode: 'pro-monthly' })).rejects.toThrow();
    });
  });

  describe('getOffers', () => {
    it('does not publish offers while self-service is disabled', async () => {
      mockConfigService.get.mockReturnValue(null);
      const caller = createCaller({ user: { id: 'user-1', role: 'ADMIN', tenantId: 'tenant-1' }, tenant: { id: 'tenant-1' } } as any);
      await expect(caller.getOffers()).resolves.toEqual({ available: false, offers: [] });
      expect(mockPrisma.billingOffer.findMany).not.toHaveBeenCalled();
    });

    it('keeps the catalog empty when no offer has explicit approval', async () => {
      mockPrisma.billingOffer.findMany.mockResolvedValue([]);
      const caller = createCaller({ user: { id: 'user-1', role: 'ADMIN', tenantId: 'tenant-1' }, tenant: { id: 'tenant-1' } } as any);

      await expect(caller.getOffers()).resolves.toEqual({ available: false, offers: [] });
      expect(mockPrisma.billingOffer.findMany).toHaveBeenCalledWith(expect.objectContaining({
        where: expect.objectContaining({ enabled: true, approvedAt: { not: null }, approvalReference: { not: null } }),
      }));
    });

    it('lists only approved offers for the configured environment and version', async () => {
      const offers = [{ code: 'start-semi', displayName: 'Start', plan: 'PRO', billingInterval: 'month', billingIntervalCount: 6, trialPeriodDays: 30, firstInvoiceDiscountAmount: 0, currency: 'BRL', currencyExponent: 2, unitAmount: 30000, catalogVersion: '2026-10-approved' }];
      mockPrisma.billingOffer.findMany.mockResolvedValue([{ ...offers[0], stripePriceId: 'price_approved', stripeCouponId: null }]);
      const caller = createCaller({ user: { id: 'user-1', role: 'ADMIN', tenantId: 'tenant-1' }, tenant: { id: 'tenant-1' } } as any);

      await expect(caller.getOffers()).resolves.toEqual({ available: true, offers });
      expect(mockPrisma.billingOffer.findMany).toHaveBeenCalledWith(expect.objectContaining({
        where: { environment: 'test', catalogVersion: '2026-10-approved', enabled: true, approvedAt: { not: null }, approvalReference: { not: null } },
      }));
      expect(mockStripeService.assertOfferPrice).toHaveBeenCalledWith(expect.objectContaining({ stripePriceId: 'price_approved' }), 'test');
      expect(JSON.stringify(await caller.getOffers())).not.toContain('price_approved');
    });

    it('hides an offer when Stripe reports its price as unavailable', async () => {
      mockPrisma.billingOffer.findMany.mockResolvedValue([{ code: 'pro-monthly', displayName: 'Pro', plan: 'PRO', billingInterval: 'month', billingIntervalCount: 1, trialPeriodDays: 30, firstInvoiceDiscountAmount: 0, stripeCouponId: null, currency: 'BRL', currencyExponent: 2, unitAmount: 9900, catalogVersion: '2026-10-approved', stripePriceId: 'price_inactive' }]);
      mockStripeService.assertOfferPrice.mockRejectedValue(new StripeOfferUnavailableError('inactive'));
      const caller = createCaller({ user: { id: 'user-1', role: 'ADMIN', tenantId: 'tenant-1' }, tenant: { id: 'tenant-1' } } as any);
      await expect(caller.getOffers()).resolves.toEqual({ available: false, offers: [] });
    });

    it('reports a retryable error when Stripe cannot verify the catalog', async () => {
      mockPrisma.billingOffer.findMany.mockResolvedValue([{ code: 'pro-monthly', displayName: 'Pro', plan: 'PRO', billingInterval: 'month', billingIntervalCount: 1, trialPeriodDays: 30, firstInvoiceDiscountAmount: 0, stripeCouponId: null, currency: 'BRL', currencyExponent: 2, unitAmount: 9900, catalogVersion: '2026-10-approved', stripePriceId: 'price_approved' }]);
      mockStripeService.assertOfferPrice.mockRejectedValue(new Error('Stripe connection unavailable'));
      const caller = createCaller({ user: { id: 'user-1', role: 'ADMIN', tenantId: 'tenant-1' }, tenant: { id: 'tenant-1' } } as any);
      await expect(caller.getOffers()).rejects.toThrow('Tente novamente');
    });
  });

  describe('getBillingStatus', () => {
    it('reports canonical tenant status and pending checkout without exposing Stripe identifiers', async () => {
      mockPrisma.tenant.findUnique.mockResolvedValue({
        plan: 'ESSENTIAL', subscriptionStatus: null, currentPeriodEnd: null,
        subscriptionOfferName: null,
        cancelAtPeriodEnd: false,
        stripeCustomerId: 'cus_123', stripeSubscriptionId: null,
      });
      mockPrisma.billingCheckoutAttempt.findFirst.mockResolvedValue({ status: 'OPEN', createdAt: new Date() });
      const caller = createCaller({ user: { id: 'user-1', role: 'ADMIN', tenantId: 'tenant-1' }, tenant: { id: 'tenant-1' } } as any);

      const result = await caller.getBillingStatus();
      expect(result).toEqual({
        plan: 'ESSENTIAL', subscriptionStatus: null, currentPeriodEnd: null,
        subscriptionOfferName: null,
        cancelAtPeriodEnd: false,
        hasStripeCustomer: true, hasSubscriptionLink: false,
        pendingCheckout: expect.objectContaining({ status: 'OPEN' }), isBillingAdmin: true,
      });
      expect(JSON.stringify(result)).not.toContain('cus_123');
      expect(mockPrisma.billingCheckoutAttempt.findFirst).toHaveBeenCalledWith(expect.objectContaining({
        where: { tenantId: 'tenant-1', status: { in: ['CREATING', 'OPEN'] } },
      }));
    });
  });

  describe('createBillingPortalSession', () => {
    it('should throw BAD_REQUEST when user has no stripeCustomerId', async () => {
      mockPrisma.tenant.findUnique.mockResolvedValue({ stripeCustomerId: null });

      const caller = createCaller({
        user: { id: 'user-1', role: 'ADMIN', tenantId: 'tenant-1' },
        tenant: { id: 'tenant-1' },
      } as any);

      await expect(
        caller.createBillingPortalSession({}),
      ).rejects.toThrow('Tenant does not have a reconciled Stripe customer.');
    });

    it('should create billing portal session when user has customer id and return url is configured', async () => {
      mockPrisma.tenant.findUnique.mockResolvedValue({ stripeCustomerId: 'cus_123' });
      mockConfigService.get.mockImplementation((key: string) => {
        if (key === 'APP_URL') return 'https://app.flowforge.com';
        return null;
      });
      mockStripeService.createBillingPortalSession.mockResolvedValue({
        url: 'https://billing.stripe.com/session_abc',
      });

      const caller = createCaller({
        user: { id: 'user-1', role: 'ADMIN', tenantId: 'tenant-1' },
        tenant: { id: 'tenant-1' },
      } as any);

      const res = await caller.createBillingPortalSession({});
      expect(res.url).toBe('https://billing.stripe.com/session_abc');
      expect(mockStripeService.createBillingPortalSession).toHaveBeenCalledWith(
        'cus_123',
        'https://app.flowforge.com',
      );
    });
  });
});
