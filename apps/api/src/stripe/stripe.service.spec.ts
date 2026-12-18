// apps/api/src/stripe/stripe.service.spec.ts
import { Test, TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../prisma/prisma.service';
import { StripeService } from './stripe.service';
import Stripe from 'stripe';
import { ConsoleLogger } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { recordWebhookProcessingDuration, webhookEventsTotal } from '../metrics/business-metrics';

// Mock Stripe library
jest.mock('stripe', () => {
  const StripeMock = jest.fn(() => ({
    customers: {
      create: jest.fn(),
      retrieve: jest.fn(),
    },
    checkout: {
      sessions: {
        create: jest.fn(),
        retrieve: jest.fn(),
      },
    },
    subscriptions: {
      retrieve: jest.fn(),
    },
    prices: {
      retrieve: jest.fn(),
    },
    coupons: {
      retrieve: jest.fn(),
    },
    products: {
      retrieve: jest.fn(),
    },
    invoices: {
      retrieve: jest.fn(),
    },
    billingPortal: {
      sessions: {
        create: jest.fn(),
      },
    },
    webhooks: {
      constructEvent: jest.fn(),
    },
  }));
  return StripeMock;
});

jest.mock('../metrics/business-metrics', () => ({
  ...jest.requireActual('../metrics/business-metrics'),
  recordWebhookProcessingDuration: jest.fn(),
  webhookEventsTotal: { add: jest.fn() },
}));

describe('StripeService', () => {
  let service: StripeService;
  let configService: ConfigService;
  let prismaService: PrismaService;
  let stripe: jest.Mocked<Stripe>;

  const MOCK_API_KEY = ['sk', 'test', 'mock'].join('_');
  const MOCK_WEBHOOK_SECRET = ['whsec', 'mock'].join('_');
  const MOCK_SUCCESS_URL = 'http://localhost:3000/success';
  const MOCK_CANCEL_URL = 'http://localhost:3000/cancel';
  const MOCK_APP_URL = 'http://localhost:3000';

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        StripeService,
        {
          provide: ConfigService,
          useValue: {
            get: jest.fn((key: string) => {
              switch (key) {
                case 'STRIPE_API_KEY':
                  return MOCK_API_KEY;
                case 'STRIPE_WEBHOOK_SECRET':
                  return MOCK_WEBHOOK_SECRET;
                case 'STRIPE_SUCCESS_URL':
                  return MOCK_SUCCESS_URL;
                case 'STRIPE_CANCEL_URL':
                  return MOCK_CANCEL_URL;
                case 'APP_URL':
                  return MOCK_APP_URL;
                default:
                  return null;
              }
            }),
          },
        },
        {
          provide: PrismaService,
          useValue: {
            user: {
              findUnique: jest.fn(),
              findMany: jest.fn(),
              update: jest.fn(),
            },
            tenant: {
              findUnique: jest.fn(),
              findFirst: jest.fn(),
              update: jest.fn(),
              updateMany: jest.fn(),
            },
            billingOffer: {
              findUnique: jest.fn(),
            },
            stripeBillingEvent: {
              create: jest.fn(),
              findUnique: jest.fn(),
              update: jest.fn(),
              updateMany: jest.fn(),
            },
            billingCheckoutAttempt: {
              create: jest.fn(),
              findUnique: jest.fn(),
              findFirst: jest.fn(),
              updateMany: jest.fn(),
            },
          },
        },
        // Mock the logger to prevent console output during tests
        { provide: ConsoleLogger, useValue: { log: jest.fn(), error: jest.fn(), warn: jest.fn() } },
      ],
    }).compile();

    service = module.get<StripeService>(StripeService);
    configService = module.get<ConfigService>(ConfigService);
    prismaService = module.get<PrismaService>(PrismaService);
    const stripeCtor = Stripe as unknown as jest.Mock;
    stripe = stripeCtor.mock.results[0].value as jest.Mocked<Stripe>;
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  it('rejects a Stripe secret key whose mode differs from the configured environment', () => {
    const mismatchedConfig = {
      get: jest.fn((key: string) => ({
        STRIPE_API_KEY: ['sk', 'live', 'example'].join('_'),
        STRIPE_MODE: 'test',
      })[key] ?? null),
    };

    expect(() => new StripeService(mismatchedConfig as unknown as ConfigService, prismaService))
      .toThrow('STRIPE_API_KEY mode does not match STRIPE_MODE.');
  });

  it('rejects an unknown Stripe mode before creating the client', () => {
    const invalidConfig = {
      get: jest.fn((key: string) => ({
        STRIPE_API_KEY: ['sk', 'test', 'example'].join('_'),
        STRIPE_MODE: 'sandbox',
      })[key] ?? null),
    };

    expect(() => new StripeService(invalidConfig as unknown as ConfigService, prismaService))
      .toThrow('STRIPE_MODE must be either test or live.');
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('createTenantCheckoutSession', () => {
    const checkoutOffer = {
      code: 'start-monthly', catalogVersion: '2026-10-approved',
      stripePriceId: 'price_123', stripeCouponId: null, trialPeriodDays: 0,
    };
    beforeEach(() => {
      (prismaService.tenant.findUnique as jest.Mock).mockResolvedValue({
        stripeCustomerId: null, stripeSubscriptionId: null, subscriptionStatus: null,
      });
      (prismaService.user.findUnique as jest.Mock).mockResolvedValue({
        tenantId: 'tenant123', email: 'admin@example.com', name: 'Admin',
      });
      (prismaService.user.findMany as jest.Mock).mockResolvedValue([]);
      (prismaService.tenant.updateMany as jest.Mock).mockResolvedValue({ count: 1 });
      (prismaService.billingCheckoutAttempt.create as jest.Mock).mockResolvedValue({ id: 'attempt123' });
      (prismaService.billingCheckoutAttempt.updateMany as jest.Mock).mockResolvedValue({ count: 1 });
      (stripe.customers.create as jest.Mock).mockResolvedValue({ id: 'cus_123' });
      (stripe.checkout.sessions.create as jest.Mock).mockResolvedValue({ id: 'cs_123', url: 'https://checkout.stripe.com/cs_123', status: 'open', expires_at: Date.now() / 1000 + 3600 });
    });

    it('attaches one tenant customer and creates a subscription checkout with tenant metadata', async () => {
      await service.createTenantCheckoutSession('tenant123', 'user123', checkoutOffer, MOCK_SUCCESS_URL, MOCK_CANCEL_URL);
      expect(stripe.customers.create).toHaveBeenCalledWith(
        { email: 'admin@example.com', name: 'Admin', metadata: { tenantId: 'tenant123' } },
        { idempotencyKey: 'flowforge-customer-tenant123' },
      );
      expect(prismaService.tenant.updateMany).toHaveBeenCalledWith({
        where: { id: 'tenant123', stripeCustomerId: null, stripeSubscriptionId: null },
        data: { stripeCustomerId: 'cus_123' },
      });
      expect(stripe.checkout.sessions.create).toHaveBeenCalledWith({
        customer: 'cus_123', line_items: [{ price: 'price_123', quantity: 1 }],
        mode: 'subscription', payment_method_collection: 'always', success_url: MOCK_SUCCESS_URL, cancel_url: MOCK_CANCEL_URL,
        metadata: { tenantId: 'tenant123', userId: 'user123', checkoutAttemptId: 'attempt123', offerCode: 'start-monthly', catalogVersion: '2026-10-approved' },
        subscription_data: { metadata: { tenantId: 'tenant123', offerCode: 'start-monthly', catalogVersion: '2026-10-approved' } },
      }, { idempotencyKey: 'flowforge-checkout-attempt123' });
    });

    it('applies the approved trial and one-time monthly coupon to subscription checkout', async () => {
      await service.createTenantCheckoutSession('tenant123', 'user123', {
        ...checkoutOffer, stripeCouponId: 'coupon-start-first-invoice', trialPeriodDays: 30,
      }, MOCK_SUCCESS_URL, MOCK_CANCEL_URL);
      expect(stripe.checkout.sessions.create).toHaveBeenCalledWith(expect.objectContaining({
        discounts: [{ coupon: 'coupon-start-first-invoice' }],
        subscription_data: {
          metadata: { tenantId: 'tenant123', offerCode: 'start-monthly', catalogVersion: '2026-10-approved' },
          trial_period_days: 30,
          trial_settings: { end_behavior: { missing_payment_method: 'cancel' } },
        },
      }), expect.any(Object));
    });

    it('blocks a user from a different tenant before calling Stripe', async () => {
      (prismaService.user.findUnique as jest.Mock).mockResolvedValue({ tenantId: 'other' });
      await expect(service.createTenantCheckoutSession('tenant123', 'user123', checkoutOffer, MOCK_SUCCESS_URL, MOCK_CANCEL_URL)).rejects.toThrow('unavailable');
      expect(stripe.customers.create).not.toHaveBeenCalled();
    });

    it('blocks checkout while a canonical subscription exists', async () => {
      (prismaService.tenant.findUnique as jest.Mock).mockResolvedValue({
        stripeCustomerId: 'cus_123', stripeSubscriptionId: 'sub_123', subscriptionStatus: 'active',
      });
      await expect(service.createTenantCheckoutSession('tenant123', 'user123', checkoutOffer, MOCK_SUCCESS_URL, MOCK_CANCEL_URL)).rejects.toThrow('already has a subscription');
      expect(stripe.checkout.sessions.create).not.toHaveBeenCalled();
    });

    it('blocks a legacy user-linked customer until reconciliation', async () => {
      (prismaService.user.findMany as jest.Mock).mockResolvedValue([{ id: 'user123' }]);
      await expect(service.createTenantCheckoutSession('tenant123', 'user123', checkoutOffer, MOCK_SUCCESS_URL, MOCK_CANCEL_URL)).rejects.toThrow('requires reconciliation');
      expect(stripe.customers.create).not.toHaveBeenCalled();
    });

    it('reuses an open checkout for a repeated request', async () => {
      (prismaService.billingCheckoutAttempt.create as jest.Mock).mockRejectedValue(
        new Prisma.PrismaClientKnownRequestError('Active checkout', { code: 'P2002', clientVersion: '7.4.0' }),
      );
      (prismaService.billingCheckoutAttempt.findFirst as jest.Mock).mockResolvedValue({
        id: 'attempt123', stripePriceId: 'price_123', stripeSessionId: 'cs_123', status: 'OPEN',
      });
      (stripe.checkout.sessions.retrieve as jest.Mock).mockResolvedValue({
        id: 'cs_123', status: 'open', url: 'https://checkout.stripe.com/cs_123', expires_at: Date.now() / 1000 + 3600,
      });
      const session = await service.createTenantCheckoutSession('tenant123', 'user123', checkoutOffer, MOCK_SUCCESS_URL, MOCK_CANCEL_URL);
      expect(session.id).toBe('cs_123');
      expect(stripe.customers.create).not.toHaveBeenCalled();
      expect(stripe.checkout.sessions.create).not.toHaveBeenCalled();
    });

    it('replaces a checkout only after Stripe confirms the old session expired', async () => {
      (prismaService.billingCheckoutAttempt.create as jest.Mock)
        .mockRejectedValueOnce(new Prisma.PrismaClientKnownRequestError('Active checkout', { code: 'P2002', clientVersion: '7.4.0' }))
        .mockResolvedValueOnce({ id: 'attempt456' });
      (prismaService.billingCheckoutAttempt.findFirst as jest.Mock).mockResolvedValue({
        id: 'attempt123', stripePriceId: 'price_123', stripeSessionId: 'cs_old', status: 'OPEN',
      });
      (stripe.checkout.sessions.retrieve as jest.Mock).mockResolvedValue({ id: 'cs_old', status: 'expired' });
      await service.createTenantCheckoutSession('tenant123', 'user123', checkoutOffer, MOCK_SUCCESS_URL, MOCK_CANCEL_URL);
      expect(prismaService.billingCheckoutAttempt.updateMany).toHaveBeenCalledWith({
        where: { id: 'attempt123', status: 'OPEN' }, data: { status: 'EXPIRED' },
      });
      expect(stripe.checkout.sessions.create).toHaveBeenCalledWith(expect.any(Object), {
        idempotencyKey: 'flowforge-checkout-attempt456',
      });
    });

    it('rejects a concurrent creation without issuing a second Stripe request', async () => {
      (prismaService.billingCheckoutAttempt.create as jest.Mock).mockRejectedValue(
        new Prisma.PrismaClientKnownRequestError('Active checkout', { code: 'P2002', clientVersion: '7.4.0' }),
      );
      (prismaService.billingCheckoutAttempt.findFirst as jest.Mock).mockResolvedValue({
        id: 'attempt123', stripePriceId: 'price_123', status: 'CREATING', createdAt: new Date(),
      });
      (prismaService.billingCheckoutAttempt.updateMany as jest.Mock).mockResolvedValue({ count: 0 });
      await expect(service.createTenantCheckoutSession('tenant123', 'user123', checkoutOffer, MOCK_SUCCESS_URL, MOCK_CANCEL_URL)).rejects.toThrow('already being created');
      expect(stripe.customers.create).not.toHaveBeenCalled();
      expect(stripe.checkout.sessions.create).not.toHaveBeenCalled();
    });

    it('refuses to repeat an uncertain checkout after the idempotency window', async () => {
      (prismaService.billingCheckoutAttempt.create as jest.Mock).mockRejectedValue(
        new Prisma.PrismaClientKnownRequestError('Active checkout', { code: 'P2002', clientVersion: '7.4.0' }),
      );
      (prismaService.billingCheckoutAttempt.findFirst as jest.Mock).mockResolvedValue({
        id: 'attempt123', stripePriceId: 'price_123', status: 'CREATING',
        createdAt: new Date(Date.now() - 25 * 60 * 60 * 1000),
      });
      await expect(service.createTenantCheckoutSession('tenant123', 'user123', checkoutOffer, MOCK_SUCCESS_URL, MOCK_CANCEL_URL)).rejects.toThrow('requires reconciliation');
      expect(stripe.checkout.sessions.create).not.toHaveBeenCalled();
    });
  });

  describe('assertOfferPrice', () => {
    const offer = {
      displayName: 'Start', stripePriceId: 'price_approved', currency: 'BRL',
      unitAmount: 9900, billingInterval: 'month', billingIntervalCount: 1,
      firstInvoiceDiscountAmount: 0, stripeCouponId: null,
    };

    it('accepts an active recurring price that matches the approved offer and environment', async () => {
      (stripe.prices.retrieve as jest.Mock).mockResolvedValue({
        active: true, livemode: false, type: 'recurring', billing_scheme: 'per_unit', currency: 'brl',
        unit_amount: 9900, recurring: { interval: 'month', interval_count: 1, usage_type: 'licensed' },
        product: { id: 'prod_123', name: 'Start', active: true, livemode: false },
      });
      await expect(service.assertOfferPrice(offer, 'test')).resolves.toBeUndefined();
      expect(stripe.prices.retrieve).toHaveBeenCalledWith('price_approved', { expand: ['product'] });
    });

    it.each([
      { active: false, livemode: false, type: 'recurring', currency: 'brl', unit_amount: 9900, recurring: { interval: 'month' } },
      { active: true, livemode: true, type: 'recurring', currency: 'brl', unit_amount: 9900, recurring: { interval: 'month' } },
      { active: true, livemode: false, type: 'recurring', currency: 'brl', unit_amount: 19900, recurring: { interval: 'month' } },
      { active: true, livemode: false, type: 'recurring', currency: 'usd', unit_amount: 9900, recurring: { interval: 'month' } },
      { active: true, livemode: false, type: 'recurring', currency: 'brl', unit_amount: 9900, recurring: { interval: 'year' } },
      { active: true, livemode: false, type: 'recurring', currency: 'brl', unit_amount: 9900, recurring: { interval: 'month' }, product: { id: 'prod_123', active: false, livemode: false } },
    ])('rejects a Stripe price that differs from the approved offer', async (price) => {
      (stripe.prices.retrieve as jest.Mock).mockResolvedValue({
        ...price,
        billing_scheme: 'per_unit',
        recurring: { usage_type: 'licensed', ...price.recurring },
        product: 'product' in price
          ? price.product
          : { id: 'prod_123', name: 'Start', active: true, livemode: price.livemode },
      });
      await expect(service.assertOfferPrice(offer, 'test')).rejects.toThrow('does not match');
    });

    it('accepts a six-month recurring price only when the interval count matches', async () => {
      (stripe.prices.retrieve as jest.Mock).mockResolvedValue({
        active: true, livemode: false, type: 'recurring', billing_scheme: 'per_unit', currency: 'brl',
        unit_amount: 30000, recurring: { interval: 'month', interval_count: 6, usage_type: 'licensed' },
        product: { id: 'prod_semi', name: 'Start', active: true, livemode: false },
      });
      await expect(service.assertOfferPrice({ ...offer, unitAmount: 30000, billingIntervalCount: 6 }, 'test')).resolves.toBeUndefined();
    });

    it('requires an active one-time coupon with the exact approved amount and currency', async () => {
      (stripe.prices.retrieve as jest.Mock).mockResolvedValue({
        active: true, livemode: false, type: 'recurring', billing_scheme: 'per_unit', currency: 'brl',
        unit_amount: 6000, recurring: { interval: 'month', interval_count: 1, usage_type: 'licensed' },
        product: { id: 'prod_start', name: 'Start', active: true, livemode: false },
      });
      (stripe.coupons.retrieve as jest.Mock).mockResolvedValue({
        id: 'coupon_start', valid: true, livemode: false, duration: 'once', amount_off: 1000, currency: 'brl',
      });
      await expect(service.assertOfferPrice({
        ...offer, unitAmount: 6000, firstInvoiceDiscountAmount: 1000, stripeCouponId: 'coupon_start',
      }, 'test')).resolves.toBeUndefined();
      expect(stripe.coupons.retrieve).toHaveBeenCalledWith('coupon_start');
    });

    it.each([
      { valid: false, livemode: false, duration: 'once', amount_off: 1000, currency: 'brl' },
      { valid: true, livemode: true, duration: 'once', amount_off: 1000, currency: 'brl' },
      { valid: true, livemode: false, duration: 'repeating', amount_off: 1000, currency: 'brl' },
      { valid: true, livemode: false, duration: 'once', amount_off: 999, currency: 'brl' },
      { valid: true, livemode: false, duration: 'once', amount_off: 1000, currency: 'usd' },
      { valid: true, livemode: false, duration: 'once', amount_off: 1000, currency: 'brl', applies_to: { products: ['prod_other'] } },
    ])('fails closed when Stripe coupon terms differ from the offer', async (coupon) => {
      (stripe.prices.retrieve as jest.Mock).mockResolvedValue({
        active: true, livemode: false, type: 'recurring', billing_scheme: 'per_unit', currency: 'brl',
        unit_amount: 6000, recurring: { interval: 'month', interval_count: 1, usage_type: 'licensed' },
        product: { id: 'prod_start', name: 'Start', active: true, livemode: false },
      });
      (stripe.coupons.retrieve as jest.Mock).mockResolvedValue(coupon);
      await expect(service.assertOfferPrice({
        ...offer, unitAmount: 6000, firstInvoiceDiscountAmount: 1000, stripeCouponId: 'coupon_start',
      }, 'test')).rejects.toThrow('does not match');
    });
  });

  describe('handleWebhookEvent', () => {
    const payload = Buffer.from('signed Stripe payload');
    const signature = 't=123,v1=abc';
    const subscription = {
      id: 'sub_123', customer: 'cus_123', status: 'active', livemode: false,
      metadata: { tenantId: 'tenant123' },
      latest_invoice: { id: 'in_123', customer: 'cus_123', status: 'paid', livemode: false },
      items: { data: [{ price: { id: 'price_123' }, current_period_end: 1792625000 }] },
    };

    beforeEach(() => {
      (configService.get as jest.Mock).mockImplementation((key: string) => ({
        STRIPE_WEBHOOK_SECRET: MOCK_WEBHOOK_SECRET,
        STRIPE_MODE: 'test',
      })[key] ?? null);
      (prismaService.billingOffer.findUnique as jest.Mock).mockImplementation(async ({ where }) =>
        where.environment_stripePriceId.stripePriceId === 'price_123'
          ? { plan: 'PRO', displayName: 'Essential', trialPeriodDays: 0, approvedAt: new Date(), approvalReference: 'approved' }
          : null,
      );
      (stripe.webhooks.constructEvent as jest.Mock).mockReturnValue({
        id: 'evt_123', type: 'customer.subscription.updated', livemode: false,
        data: { object: subscription },
      });
      (stripe.subscriptions.retrieve as jest.Mock).mockResolvedValue(subscription);
      (prismaService.tenant.findUnique as jest.Mock).mockResolvedValue({
        stripeCustomerId: 'cus_123', stripeSubscriptionId: null,
      });
      (prismaService.tenant.updateMany as jest.Mock).mockResolvedValue({ count: 1 });
    });

    it('projects the current Stripe state onto the canonical tenant and records the event', async () => {
      await service.handleWebhookEvent(payload, signature);

      expect(stripe.webhooks.constructEvent).toHaveBeenCalledWith(payload, signature, MOCK_WEBHOOK_SECRET);
      expect(stripe.subscriptions.retrieve).toHaveBeenCalledWith('sub_123', { expand: ['latest_invoice'] });
      expect(prismaService.stripeBillingEvent.create).toHaveBeenCalledWith({
        data: expect.objectContaining({ eventId: 'evt_123', status: 'PROCESSING', livemode: false }),
      });
      expect(prismaService.tenant.updateMany).toHaveBeenCalledWith({
        where: {
          id: 'tenant123', stripeCustomerId: 'cus_123',
          OR: [{ stripeSubscriptionId: null }, { stripeSubscriptionId: 'sub_123' }],
        },
        data: {
          plan: 'PRO', stripeSubscriptionId: 'sub_123',
          subscriptionStatus: 'active', subscriptionOfferName: 'Essential', currentPeriodEnd: expect.any(Date), cancelAtPeriodEnd: false,
        },
      });
      expect(prismaService.stripeBillingEvent.update).toHaveBeenCalledWith({
        where: { eventId: 'evt_123' },
        data: expect.objectContaining({ status: 'PROCESSED', tenantId: 'tenant123' }),
      });
      expect(webhookEventsTotal.add).toHaveBeenCalledWith(1, { source: 'stripe', status: 'success' });
      expect(recordWebhookProcessingDuration).toHaveBeenCalledWith(expect.any(Number), { source: 'stripe', status: 'success' });
      expect(prismaService.user.update).not.toHaveBeenCalled();
    });

    it('uses current Stripe state when an old active event arrives after cancellation', async () => {
      (stripe.subscriptions.retrieve as jest.Mock).mockResolvedValue({ ...subscription, status: 'canceled' });
      await service.handleWebhookEvent(payload, signature);
      expect(prismaService.tenant.updateMany).toHaveBeenCalledWith(expect.objectContaining({
        data: expect.objectContaining({ plan: 'ESSENTIAL', subscriptionStatus: 'canceled', currentPeriodEnd: null }),
      }));
    });

    it('keeps paid CRM access until the scheduled end of a period-end cancellation', async () => {
      const periodEnd = 1792625000;
      (stripe.subscriptions.retrieve as jest.Mock).mockResolvedValue({
        ...subscription,
        cancel_at_period_end: true,
        current_period_end: periodEnd,
      });

      await service.handleWebhookEvent(payload, signature);

      expect(prismaService.tenant.updateMany).toHaveBeenCalledWith(expect.objectContaining({
        data: expect.objectContaining({
          plan: 'PRO',
          subscriptionStatus: 'active',
          currentPeriodEnd: new Date(periodEnd * 1000),
          cancelAtPeriodEnd: true,
        }),
      }));
    });

    it.each(['past_due', 'unpaid', 'canceled', 'incomplete', 'incomplete_expired', 'paused'])(
      'keeps CRM unavailable for Stripe status %s until approved paid access is confirmed',
      async (status) => {
        (stripe.subscriptions.retrieve as jest.Mock).mockResolvedValue({ ...subscription, status });
        await service.handleWebhookEvent(payload, signature);
        expect(prismaService.tenant.updateMany).toHaveBeenCalledWith(expect.objectContaining({
          data: expect.objectContaining({ plan: 'ESSENTIAL', subscriptionStatus: status, currentPeriodEnd: null }),
        }));
      },
    );

    it('grants CRM during an explicitly approved trial and records the offer label and trial end', async () => {
      (stripe.subscriptions.retrieve as jest.Mock).mockResolvedValue({
        ...subscription, status: 'trialing', trial_end: 1792625000,
      });
      (prismaService.billingOffer.findUnique as jest.Mock).mockResolvedValue({
        plan: 'PRO', displayName: 'Essential', trialPeriodDays: 30,
        approvedAt: new Date(), approvalReference: 'approved',
      });

      await service.handleWebhookEvent(payload, signature);

      expect(prismaService.tenant.updateMany).toHaveBeenCalledWith(expect.objectContaining({
        data: expect.objectContaining({
          plan: 'PRO', subscriptionStatus: 'trialing', subscriptionOfferName: 'Essential',
          currentPeriodEnd: new Date(1792625000 * 1000),
        }),
      }));
    });

    it('does not grant CRM while the current invoice is unpaid despite an active subscription', async () => {
      (stripe.subscriptions.retrieve as jest.Mock).mockResolvedValue({
        ...subscription,
        latest_invoice: { ...subscription.latest_invoice, status: 'open' },
      });
      await service.handleWebhookEvent(payload, signature);
      expect(prismaService.tenant.updateMany).toHaveBeenCalledWith(expect.objectContaining({
        data: expect.objectContaining({ plan: 'ESSENTIAL', subscriptionStatus: 'active', currentPeriodEnd: null }),
      }));
      expect(prismaService.stripeBillingEvent.update).toHaveBeenCalledWith({
        where: { eventId: 'evt_123' },
        data: expect.objectContaining({ status: 'PROCESSED' }),
      });
    });

    it('retrieves an unexpanded latest invoice before granting CRM', async () => {
      (stripe.subscriptions.retrieve as jest.Mock).mockResolvedValue({ ...subscription, latest_invoice: 'in_123' });
      (stripe.invoices.retrieve as jest.Mock).mockResolvedValue(subscription.latest_invoice);
      await service.handleWebhookEvent(payload, signature);
      expect(stripe.invoices.retrieve).toHaveBeenCalledWith('in_123');
      expect(prismaService.tenant.updateMany).toHaveBeenCalledWith(expect.objectContaining({
        data: expect.objectContaining({ plan: 'PRO' }),
      }));
    });

    it('rejects a latest invoice belonging to another Stripe customer', async () => {
      (stripe.subscriptions.retrieve as jest.Mock).mockResolvedValue({
        ...subscription, latest_invoice: { ...subscription.latest_invoice, customer: 'cus_other' },
      });
      await expect(service.handleWebhookEvent(payload, signature)).rejects.toThrow('latest invoice does not match');
      expect(webhookEventsTotal.add).toHaveBeenCalledWith(1, { source: 'stripe', status: 'error' });
      expect(recordWebhookProcessingDuration).toHaveBeenCalledWith(expect.any(Number), { source: 'stripe', status: 'error' });
      expect(prismaService.tenant.updateMany).toHaveBeenCalledWith(expect.objectContaining({
        data: expect.objectContaining({ plan: 'ESSENTIAL', currentPeriodEnd: null }),
      }));
    });

    it('reconciles the current subscription when a paid invoice event arrives', async () => {
      (stripe.webhooks.constructEvent as jest.Mock).mockReturnValue({
        id: 'evt_invoice_paid', type: 'invoice.paid', livemode: false,
        data: { object: {
          id: 'in_123', customer: 'cus_123',
          parent: { type: 'subscription_details', subscription_details: { subscription: 'sub_123' } },
        } },
      });
      await service.handleWebhookEvent(payload, signature);
      expect(prismaService.tenant.updateMany).toHaveBeenCalledWith(expect.objectContaining({
        data: expect.objectContaining({ plan: 'PRO' }),
      }));
    });

    it('reconciles to ESSENTIAL when a failed invoice is the latest invoice', async () => {
      (stripe.webhooks.constructEvent as jest.Mock).mockReturnValue({
        id: 'evt_invoice_failed', type: 'invoice.payment_failed', livemode: false,
        data: { object: {
          id: 'in_123', customer: 'cus_123',
          parent: { type: 'subscription_details', subscription_details: { subscription: 'sub_123' } },
        } },
      });
      (stripe.subscriptions.retrieve as jest.Mock).mockResolvedValue({
        ...subscription, latest_invoice: { ...subscription.latest_invoice, status: 'open' },
      });
      await service.handleWebhookEvent(payload, signature);
      expect(prismaService.tenant.updateMany).toHaveBeenCalledWith(expect.objectContaining({
        data: expect.objectContaining({ plan: 'ESSENTIAL', currentPeriodEnd: null }),
      }));
    });

    it('fails closed and records a reconciliation error for unknown prices', async () => {
      (stripe.subscriptions.retrieve as jest.Mock).mockResolvedValue({
        ...subscription, items: { data: [{ price: { id: 'price_unknown' } }] },
      });
      await expect(service.handleWebhookEvent(payload, signature)).rejects.toThrow('approved environment catalog');
      expect(prismaService.tenant.updateMany).toHaveBeenCalledWith(expect.objectContaining({
        data: expect.objectContaining({ plan: 'ESSENTIAL', subscriptionStatus: 'active', currentPeriodEnd: null }),
      }));
      expect(prismaService.stripeBillingEvent.update).toHaveBeenCalledWith({
        where: { eventId: 'evt_123' },
        data: expect.objectContaining({ status: 'FAILED' }),
      });
    });

    it('suspends stale CRM rights when the active subscription has no price', async () => {
      (stripe.subscriptions.retrieve as jest.Mock).mockResolvedValue({
        ...subscription, items: { data: [] },
      });
      await expect(service.handleWebhookEvent(payload, signature)).rejects.toThrow('unsupported number of price items');
      expect(prismaService.tenant.updateMany).toHaveBeenCalledWith(expect.objectContaining({
        data: expect.objectContaining({ plan: 'ESSENTIAL', currentPeriodEnd: null }),
      }));
    });

    it('rejects an event whose customer is not linked to the canonical tenant', async () => {
      (prismaService.tenant.findUnique as jest.Mock).mockResolvedValue({
        stripeCustomerId: 'cus_other', stripeSubscriptionId: null,
      });
      await expect(service.handleWebhookEvent(payload, signature)).rejects.toThrow('not reconciled');
      expect(prismaService.tenant.updateMany).not.toHaveBeenCalled();
    });

    it('rejects a fetched subscription from another Stripe environment', async () => {
      (stripe.subscriptions.retrieve as jest.Mock).mockResolvedValue({ ...subscription, livemode: true });
      await expect(service.handleWebhookEvent(payload, signature)).rejects.toThrow('subscription environment');
      expect(prismaService.tenant.updateMany).not.toHaveBeenCalled();
    });

    it('rejects a checkout event with contradictory tenant metadata', async () => {
      (stripe.webhooks.constructEvent as jest.Mock).mockReturnValue({
        id: 'evt_checkout', type: 'checkout.session.completed', livemode: false,
        data: { object: { id: 'cs_123', customer: 'cus_123', subscription: 'sub_123', metadata: { tenantId: 'other' } } },
      });
      await expect(service.handleWebhookEvent(payload, signature)).rejects.toThrow('does not match');
      expect(prismaService.tenant.updateMany).not.toHaveBeenCalled();
    });

    it('completes the matching checkout reservation after projecting the subscription', async () => {
      (stripe.webhooks.constructEvent as jest.Mock).mockReturnValue({
        id: 'evt_checkout', type: 'checkout.session.completed', livemode: false,
        data: { object: {
          id: 'cs_123', customer: 'cus_123', subscription: 'sub_123',
          metadata: { tenantId: 'tenant123', checkoutAttemptId: 'attempt123' },
        } },
      });
      (prismaService.billingCheckoutAttempt.findUnique as jest.Mock).mockResolvedValue({
        tenantId: 'tenant123', stripeSessionId: 'cs_123',
      });
      (prismaService.billingCheckoutAttempt.updateMany as jest.Mock).mockResolvedValue({ count: 1 });
      await service.handleWebhookEvent(payload, signature);
      expect(prismaService.billingCheckoutAttempt.updateMany).toHaveBeenCalledWith({
        where: {
          id: 'attempt123', tenantId: 'tenant123',
          status: { in: ['CREATING', 'OPEN', 'COMPLETED'] },
          OR: [{ stripeSessionId: null }, { stripeSessionId: 'cs_123' }],
        },
        data: { status: 'COMPLETED', stripeSessionId: 'cs_123', leaseUntil: expect.any(Date) },
      });
    });

    it('rejects a checkout event pointing at another tenant reservation', async () => {
      (stripe.webhooks.constructEvent as jest.Mock).mockReturnValue({
        id: 'evt_checkout', type: 'checkout.session.completed', livemode: false,
        data: { object: {
          id: 'cs_123', customer: 'cus_123', subscription: 'sub_123',
          metadata: { tenantId: 'tenant123', checkoutAttemptId: 'attempt123' },
        } },
      });
      (prismaService.billingCheckoutAttempt.findUnique as jest.Mock).mockResolvedValue({
        tenantId: 'other', stripeSessionId: 'cs_123',
      });
      await expect(service.handleWebhookEvent(payload, signature)).rejects.toThrow('does not match the reserved');
      expect(prismaService.tenant.updateMany).not.toHaveBeenCalled();
    });

    it('does not persist an event with an invalid signature', async () => {
      (stripe.webhooks.constructEvent as jest.Mock).mockImplementation(() => { throw new Error('Invalid signature'); });
      await expect(service.handleWebhookEvent(payload, signature)).rejects.toThrow('Webhook signature verification failed');
      expect(prismaService.stripeBillingEvent.create).not.toHaveBeenCalled();
    });

    it('does not persist an event from the wrong Stripe environment', async () => {
      (stripe.webhooks.constructEvent as jest.Mock).mockReturnValue({
        id: 'evt_live', type: 'customer.subscription.updated', livemode: true,
        data: { object: subscription },
      });
      await expect(service.handleWebhookEvent(payload, signature)).rejects.toThrow('environment');
      expect(prismaService.stripeBillingEvent.create).not.toHaveBeenCalled();
    });

    it('acknowledges a duplicate processed event without projecting twice', async () => {
      (prismaService.stripeBillingEvent.create as jest.Mock).mockRejectedValue(
        new Prisma.PrismaClientKnownRequestError('Duplicate event', { code: 'P2002', clientVersion: '7.4.0' }),
      );
      (prismaService.stripeBillingEvent.findUnique as jest.Mock).mockResolvedValue({
        eventType: 'customer.subscription.updated', livemode: false,
        objectId: 'sub_123', status: 'PROCESSED',
      });
      await service.handleWebhookEvent(payload, signature);
      expect(stripe.subscriptions.retrieve).not.toHaveBeenCalled();
      expect(prismaService.tenant.updateMany).not.toHaveBeenCalled();
    });

    it('reclaims a failed event before retrying its projection', async () => {
      (prismaService.stripeBillingEvent.create as jest.Mock).mockRejectedValue(
        new Prisma.PrismaClientKnownRequestError('Duplicate event', { code: 'P2002', clientVersion: '7.4.0' }),
      );
      (prismaService.stripeBillingEvent.findUnique as jest.Mock).mockResolvedValue({
        eventType: 'customer.subscription.updated', livemode: false,
        objectId: 'sub_123', status: 'FAILED',
      });
      (prismaService.stripeBillingEvent.updateMany as jest.Mock).mockResolvedValue({ count: 1 });
      await service.handleWebhookEvent(payload, signature);
      expect(prismaService.stripeBillingEvent.updateMany).toHaveBeenCalledWith(expect.objectContaining({
        data: expect.objectContaining({ attemptCount: { increment: 1 }, status: 'PROCESSING' }),
      }));
      expect(prismaService.tenant.updateMany).toHaveBeenCalledTimes(1);
    });

    it('returns a retryable failure while another delivery holds the event lease', async () => {
      (prismaService.stripeBillingEvent.create as jest.Mock).mockRejectedValue(
        new Prisma.PrismaClientKnownRequestError('Duplicate event', { code: 'P2002', clientVersion: '7.4.0' }),
      );
      (prismaService.stripeBillingEvent.findUnique as jest.Mock).mockResolvedValue({
        eventType: 'customer.subscription.updated', livemode: false,
        objectId: 'sub_123', status: 'PROCESSING',
      });
      (prismaService.stripeBillingEvent.updateMany as jest.Mock).mockResolvedValue({ count: 0 });
      await expect(service.handleWebhookEvent(payload, signature)).rejects.toThrow('already being processed');
      expect(prismaService.tenant.updateMany).not.toHaveBeenCalled();
    });
  });

  describe('createBillingPortalSession', () => {
    const mockCustomerId = 'cus_123';
    const mockReturnUrl = 'http://localhost:3000/settings/billing';
    const mockPortalSession = { id: 'bps_123', url: 'http://portal.stripe.com' };

    it('should create a Stripe billing portal session', async () => {
      (stripe.billingPortal.sessions.create as jest.Mock).mockResolvedValue(mockPortalSession);

      const session = await service.createBillingPortalSession(mockCustomerId, mockReturnUrl);

      expect(stripe.billingPortal.sessions.create).toHaveBeenCalledWith({
        customer: mockCustomerId,
        return_url: mockReturnUrl,
      });
      expect(session).toEqual(mockPortalSession);
    });
  });
});
