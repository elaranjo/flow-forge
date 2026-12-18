// apps/api/src/stripe/stripe.service.ts
import { Injectable, Logger } from '@nestjs/common';
import Stripe from 'stripe';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../prisma/prisma.service';
import { BillingCheckoutAttempt, BillingOffer, Prisma, TenantPlan } from '@prisma/client';
import { recordWebhookProcessingDuration, webhookEventsTotal } from '../metrics/business-metrics';

class UnapprovedStripePriceError extends Error {}
export class StripeOfferUnavailableError extends Error {}

@Injectable()
export class StripeService {
  private stripe: Stripe;
  private readonly logger = new Logger(StripeService.name);

  constructor(
    private configService: ConfigService,
    private prisma: PrismaService,
  ) {
    const configuredApiKey = this.configService.get<string>('STRIPE_API_KEY');
    const configuredMode = this.configService.get<string>('STRIPE_MODE') ?? 'test';
    if (configuredMode !== 'test' && configuredMode !== 'live') {
      throw new Error('STRIPE_MODE must be either test or live.');
    }
    const stripeApiKey = configuredApiKey ?? `sk_${configuredMode}_placeholder`;
    if (!configuredApiKey) {
      this.logger.warn('STRIPE_API_KEY is not configured. Stripe calls may fail until it is set.');
    } else {
      const keyMode = /^(?:sk|rk)_(test|live)_/.exec(configuredApiKey)?.[1];
      if (keyMode !== configuredMode) {
        throw new Error('STRIPE_API_KEY mode does not match STRIPE_MODE.');
      }
    }

    this.stripe = new Stripe(stripeApiKey);
  }

  // --- Checkout and Subscriptions ---
  async assertOfferPrice(
    offer: Pick<BillingOffer, 'displayName' | 'stripePriceId' | 'currency' | 'unitAmount' | 'billingInterval' | 'billingIntervalCount' | 'firstInvoiceDiscountAmount' | 'stripeCouponId'>,
    environment: 'test' | 'live',
  ): Promise<void> {
    const price = await this.stripe.prices.retrieve(offer.stripePriceId, { expand: ['product'] });
    const product = typeof price.product === 'string'
      ? await this.stripe.products.retrieve(price.product)
      : price.product;
    if (
      !price.active ||
      price.livemode !== (environment === 'live') ||
      price.type !== 'recurring' ||
      price.billing_scheme !== 'per_unit' ||
      price.recurring?.usage_type !== 'licensed' ||
      !product || 'deleted' in product || !product.active ||
      product.livemode !== price.livemode ||
      product.name !== offer.displayName ||
      price.currency.toUpperCase() !== offer.currency ||
      price.unit_amount !== offer.unitAmount ||
      price.recurring?.interval !== offer.billingInterval ||
      (price.recurring?.interval_count ?? 1) !== offer.billingIntervalCount
    ) {
      throw new StripeOfferUnavailableError('Stripe price does not match the approved offer.');
    }

    if (offer.firstInvoiceDiscountAmount === 0) {
      if (offer.stripeCouponId) throw new StripeOfferUnavailableError('Stripe coupon does not match the approved offer.');
      return;
    }
    if (!offer.stripeCouponId) throw new StripeOfferUnavailableError('Stripe coupon does not match the approved offer.');
    const coupon = await this.stripe.coupons.retrieve(offer.stripeCouponId);
    const couponProducts = coupon.applies_to?.products;
    if (
      !coupon.valid ||
      coupon.livemode !== (environment === 'live') ||
      coupon.duration !== 'once' ||
      coupon.amount_off !== offer.firstInvoiceDiscountAmount ||
      coupon.currency?.toUpperCase() !== offer.currency ||
      (Boolean(couponProducts?.length) && !couponProducts?.includes(product.id))
    ) {
      throw new StripeOfferUnavailableError('Stripe coupon does not match the approved offer.');
    }
  }

  async createTenantCheckoutSession(
    tenantId: string,
    userId: string,
    offer: Pick<BillingOffer, 'code' | 'catalogVersion' | 'stripePriceId' | 'stripeCouponId' | 'trialPeriodDays'>,
    successUrl: string,
    cancelUrl: string,
  ): Promise<Stripe.Checkout.Session> {
    const [tenant, user] = await Promise.all([
      this.prisma.tenant.findUnique({
        where: { id: tenantId },
        select: { stripeCustomerId: true, stripeSubscriptionId: true, subscriptionStatus: true },
      }),
      this.prisma.user.findUnique({
        where: { id: userId },
        select: { tenantId: true, email: true, name: true },
      }),
    ]);
    if (!tenant || !user || user.tenantId !== tenantId) throw new Error('Billing account is unavailable.');
    if (tenant.stripeSubscriptionId) {
      throw new Error('Tenant already has a subscription link. Manage or reconcile it before a new checkout.');
    }

    if (!tenant.stripeCustomerId) {
      const legacyLinks = await this.prisma.user.findMany({
        where: {
          tenantId,
          OR: [{ stripeCustomerId: { not: null } }, { stripeSubscriptionId: { not: null } }],
        },
        select: { id: true },
        take: 1,
      });
      if (legacyLinks.length) throw new Error('Legacy Stripe customer requires reconciliation before checkout.');
    }

    const reservation = await this.reserveCheckoutAttempt(tenantId, offer.stripePriceId);
    if ('session' in reservation) return reservation.session;
    const attempt = reservation.attempt;

    try {
      let customerId = tenant.stripeCustomerId;
      if (customerId) {
        const customer = await this.stripe.customers.retrieve(customerId);
        if (customer.deleted || customer.metadata?.tenantId !== tenantId) {
          throw new Error('Canonical Stripe customer requires reconciliation.');
        }
      } else {
        const customer = await this.stripe.customers.create(
          { email: user.email, name: user.name ?? undefined, metadata: { tenantId } },
          { idempotencyKey: `flowforge-customer-${tenantId}` },
        );
        const attached = await this.prisma.tenant.updateMany({
          where: { id: tenantId, stripeCustomerId: null, stripeSubscriptionId: null },
          data: { stripeCustomerId: customer.id },
        });
        if (attached.count === 1) {
          customerId = customer.id;
        } else {
          const current = await this.prisma.tenant.findUnique({
            where: { id: tenantId },
            select: { stripeCustomerId: true },
          });
          if (current?.stripeCustomerId !== customer.id) {
            throw new Error('Canonical Stripe customer changed during checkout.');
          }
          customerId = current.stripeCustomerId;
        }
      }

      const subscriptionData: Stripe.Checkout.SessionCreateParams.SubscriptionData = {
        metadata: { tenantId, offerCode: offer.code, catalogVersion: offer.catalogVersion },
      };
      if (offer.trialPeriodDays > 0) {
        subscriptionData.trial_period_days = offer.trialPeriodDays;
        subscriptionData.trial_settings = {
          end_behavior: { missing_payment_method: 'cancel' },
        };
      }

      const sessionParams: Stripe.Checkout.SessionCreateParams = {
          customer: customerId,
          line_items: [{ price: offer.stripePriceId, quantity: 1 }],
          mode: 'subscription',
          payment_method_collection: 'always',
          success_url: successUrl,
          cancel_url: cancelUrl,
          metadata: { tenantId, userId, checkoutAttemptId: attempt.id, offerCode: offer.code, catalogVersion: offer.catalogVersion },
          subscription_data: subscriptionData,
        };
      if (offer.stripeCouponId) sessionParams.discounts = [{ coupon: offer.stripeCouponId }];

      const session = await this.stripe.checkout.sessions.create(
        sessionParams,
        { idempotencyKey: `flowforge-checkout-${attempt.id}` },
      );
      if (!session.url || session.status !== 'open') {
        throw new Error('Stripe Checkout did not return an open session.');
      }
      const saved = await this.prisma.billingCheckoutAttempt.updateMany({
        where: { id: attempt.id, status: 'CREATING' },
        data: {
          status: 'OPEN',
          stripeSessionId: session.id,
          checkoutUrl: session.url,
          expiresAt: new Date(session.expires_at * 1000),
          leaseUntil: new Date(session.expires_at * 1000),
          lastErrorCode: null,
        },
      });
      if (saved.count !== 1) throw new Error('Checkout reservation changed during session creation.');
      return session;
    } catch (error) {
      await this.prisma.billingCheckoutAttempt.updateMany({
        where: { id: attempt.id, status: 'CREATING' },
        data: { leaseUntil: new Date(), lastErrorCode: error instanceof Error ? error.message.slice(0, 160) : 'UNKNOWN' },
      });
      throw error;
    }
  }

  private async reserveCheckoutAttempt(
    tenantId: string,
    priceId: string,
  ): Promise<{ attempt: BillingCheckoutAttempt } | { session: Stripe.Checkout.Session }> {
    const leaseUntil = new Date(Date.now() + 60_000);
    try {
      const attempt = await this.prisma.billingCheckoutAttempt.create({
        data: { tenantId, stripePriceId: priceId, status: 'CREATING', leaseUntil },
      });
      return { attempt };
    } catch (error) {
      if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== 'P2002') throw error;
    }

    const existing = await this.prisma.billingCheckoutAttempt.findFirst({
      where: { tenantId, status: { in: ['CREATING', 'OPEN'] } },
      orderBy: { createdAt: 'desc' },
    });
    if (!existing) throw new Error('Checkout reservation changed. Retry the request.');
    if (existing.stripePriceId !== priceId) throw new Error('Tenant has another pending checkout offer.');

    if (existing.status === 'OPEN') {
      if (!existing.stripeSessionId) throw new Error('Open checkout reservation has no Stripe session.');
      const session = await this.stripe.checkout.sessions.retrieve(existing.stripeSessionId);
      if (session.status === 'open') {
        if (session.url && session.expires_at * 1000 > Date.now()) return { session };
        throw new Error('Open Stripe Checkout session requires reconciliation before replacement.');
      }
      if (session.status === 'complete') {
        await this.prisma.billingCheckoutAttempt.updateMany({
          where: { id: existing.id, status: 'OPEN' },
          data: { status: 'COMPLETED' },
        });
        throw new Error('Checkout completed and is awaiting subscription reconciliation.');
      }
      if (session.status !== 'expired') throw new Error('Unknown Stripe Checkout state requires reconciliation.');
      const expired = await this.prisma.billingCheckoutAttempt.updateMany({
        where: { id: existing.id, status: 'OPEN' },
        data: { status: 'EXPIRED' },
      });
      if (expired.count !== 1) throw new Error('Checkout reservation changed. Retry the request.');
      return this.reserveCheckoutAttempt(tenantId, priceId);
    }

    if (existing.createdAt.getTime() + 23 * 60 * 60 * 1000 < Date.now()) {
      throw new Error('Uncertain Checkout session requires reconciliation before retry.');
    }
    const resumed = await this.prisma.billingCheckoutAttempt.updateMany({
      where: { id: existing.id, status: 'CREATING', leaseUntil: { lte: new Date() } },
      data: { leaseUntil, lastErrorCode: null },
    });
    if (resumed.count !== 1) throw new Error('Checkout is already being created. Retry shortly.');
    return { attempt: existing };
  }

  async handleWebhookEvent(payload: Buffer, signature: string): Promise<void> {
    const webhookSecret = this.configService.get<string>('STRIPE_WEBHOOK_SECRET');
    if (!webhookSecret) {
      throw new Error('STRIPE_WEBHOOK_SECRET is not configured.');
    }

    let event: Stripe.Event;

    try {
      event = this.stripe.webhooks.constructEvent(payload, signature, webhookSecret);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Unknown error';
      this.logger.error(`Webhook signature verification failed: ${message}`);
      throw new Error('Webhook signature verification failed.');
    }

    const mode = this.configService.get<string>('STRIPE_MODE');
    if ((mode !== 'test' && mode !== 'live') || event.livemode !== (mode === 'live')) {
      throw new Error('Stripe event environment does not match the configured billing environment.');
    }

    const startedAt = performance.now();
    let status: 'success' | 'error' = 'error';

    try {
      if (!(await this.claimWebhookEvent(event))) {
        status = 'success';
        return;
      }

      let tenantId: string | undefined;
      switch (event.type) {
        case 'checkout.session.completed': {
          const session = event.data.object as Stripe.Checkout.Session;
          if (!session.metadata?.tenantId || typeof session.subscription !== 'string' || typeof session.customer !== 'string') {
            throw new Error('Checkout event is missing the required tenant, customer, or subscription identifier.');
          }
          const attemptId = session.metadata.checkoutAttemptId;
          if (attemptId) {
            const attempt = await this.prisma.billingCheckoutAttempt.findUnique({ where: { id: attemptId } });
            if (!attempt || attempt.tenantId !== session.metadata.tenantId || (attempt.stripeSessionId && attempt.stripeSessionId !== session.id)) {
              throw new Error('Checkout event does not match the reserved tenant session.');
            }
          }
          tenantId = await this.projectCurrentSubscription(session.subscription, session.customer, session.metadata.tenantId);
          if (attemptId) {
            const completed = await this.prisma.billingCheckoutAttempt.updateMany({
              where: {
                id: attemptId,
                tenantId,
                status: { in: ['CREATING', 'OPEN', 'COMPLETED'] },
                OR: [{ stripeSessionId: null }, { stripeSessionId: session.id }],
              },
              data: { status: 'COMPLETED', stripeSessionId: session.id, leaseUntil: new Date() },
            });
            if (completed.count !== 1) throw new Error('Checkout reservation changed before completion.');
          }
          break;
        }
        case 'customer.subscription.created':
        case 'customer.subscription.updated':
        case 'customer.subscription.deleted': {
          const subscription = event.data.object as Stripe.Subscription;
          tenantId = await this.projectCurrentSubscription(subscription.id);
          break;
        }
        case 'invoice.paid':
        case 'invoice.payment_failed': {
          const invoice = event.data.object as Stripe.Invoice;
          const subscriptionRef = invoice.parent?.subscription_details?.subscription;
          const customerRef = invoice.customer;
          if (subscriptionRef && customerRef) {
            const subscriptionId = typeof subscriptionRef === 'string' ? subscriptionRef : subscriptionRef.id;
            const customerId = typeof customerRef === 'string' ? customerRef : customerRef.id;
            tenantId = await this.projectCurrentSubscription(subscriptionId, customerId);
          }
          break;
        }
        default:
          this.logger.log(`Stripe event ${event.type} recorded without a billing projection.`);
      }

      await this.prisma.stripeBillingEvent.update({
        where: { eventId: event.id },
        data: { status: 'PROCESSED', processedAt: new Date(), leaseUntil: new Date(), tenantId: tenantId ?? null, lastErrorCode: null },
      });
      status = 'success';
    } catch (error) {
      const errorCode = error instanceof Error ? error.message.slice(0, 160) : 'UNKNOWN';
      await this.prisma.stripeBillingEvent.update({
        where: { eventId: event.id },
        data: { status: 'FAILED', leaseUntil: new Date(), lastErrorCode: errorCode },
      });
      throw error;
    } finally {
      const durationMs = Math.max(0, performance.now() - startedAt);
      const attributes = { source: 'stripe', status } as const;
      webhookEventsTotal.add(1, attributes);
      recordWebhookProcessingDuration(durationMs, attributes);
    }
  }

  private async claimWebhookEvent(event: Stripe.Event): Promise<boolean> {
    const leaseUntil = new Date(Date.now() + 60_000);
    const object = event.data.object as { id?: string };
    try {
      await this.prisma.stripeBillingEvent.create({
        data: {
          eventId: event.id,
          eventType: event.type,
          livemode: event.livemode,
          objectId: object.id ?? null,
          status: 'PROCESSING',
          leaseUntil,
        },
      });
      return true;
    } catch (error) {
      if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== 'P2002') throw error;
    }

    const existing = await this.prisma.stripeBillingEvent.findUnique({ where: { eventId: event.id } });
    if (!existing) throw new Error('Stripe event ledger has a conflicting identifier.');
    if (existing.eventType !== event.type || existing.livemode !== event.livemode || existing.objectId !== (object.id ?? null)) {
      throw new Error('Stripe event identifier conflicts with a different payload.');
    }
    if (existing.status === 'PROCESSED') return false;

    const claimed = await this.prisma.stripeBillingEvent.updateMany({
      where: {
        eventId: event.id,
        status: { in: ['FAILED', 'PROCESSING'] },
        leaseUntil: { lte: new Date() },
      },
      data: { status: 'PROCESSING', leaseUntil, attemptCount: { increment: 1 }, lastErrorCode: null },
    });
    if (claimed.count !== 1) throw new Error('Stripe event is already being processed.');
    return true;
  }

  private async mapPriceToTenantOffer(priceId?: string | null): Promise<Pick<BillingOffer, 'plan' | 'displayName' | 'trialPeriodDays'> | null> {
    if (!priceId) throw new UnapprovedStripePriceError('Stripe subscription has no price.');

    const environment = this.configService.get<string>('STRIPE_MODE');
    if (environment !== 'test' && environment !== 'live') throw new Error('Stripe billing environment is not configured.');
    const offer = await this.prisma.billingOffer.findUnique({
      where: { environment_stripePriceId: { environment, stripePriceId: priceId } },
    });
    if (offer?.approvedAt && offer.approvalReference && offer.plan !== TenantPlan.ESSENTIAL) {
      return { plan: offer.plan, displayName: offer.displayName, trialPeriodDays: offer.trialPeriodDays };
    }

    throw new UnapprovedStripePriceError('Stripe subscription price is not in the approved environment catalog.');
  }

  private resolveCurrentPeriodEnd(
    subscription: Stripe.Subscription | Stripe.Response<Stripe.Subscription>,
  ): Date | null {
    if (subscription.status === 'trialing' && subscription.trial_end) {
      return new Date(subscription.trial_end * 1000);
    }
    const rawEnd = (subscription as any).current_period_end ?? subscription.items?.data?.[0]?.current_period_end;
    if (typeof rawEnd !== 'number') {
      return null;
    }
    return new Date(rawEnd * 1000);
  }

  private async hasPaidLatestInvoice(subscription: Stripe.Subscription, customerId: string): Promise<boolean> {
    const reference = subscription.latest_invoice;
    if (!reference) return false;
    const invoice = typeof reference === 'string' ? await this.stripe.invoices.retrieve(reference) : reference;
    const invoiceCustomer = typeof invoice.customer === 'string' ? invoice.customer : invoice.customer?.id;
    if (invoice.livemode !== subscription.livemode || invoiceCustomer !== customerId) {
      throw new Error('Stripe latest invoice does not match the subscription customer or environment.');
    }
    return invoice.status === 'paid';
  }

  private async projectCurrentSubscription(
    subscriptionId: string,
    expectedCustomerId?: string,
    expectedTenantId?: string,
  ): Promise<string> {
    const subscription = await this.stripe.subscriptions.retrieve(subscriptionId, { expand: ['latest_invoice'] });
    if (subscription.livemode !== (this.configService.get<string>('STRIPE_MODE') === 'live')) {
      throw new Error('Stripe subscription environment does not match the configured billing environment.');
    }
    const customerId = typeof subscription.customer === 'string' ? subscription.customer : subscription.customer.id;
    const tenantId = subscription.metadata?.tenantId;
    if (!tenantId || (expectedTenantId && expectedTenantId !== tenantId) || (expectedCustomerId && expectedCustomerId !== customerId)) {
      throw new Error('Stripe subscription tenant or customer does not match the signed event.');
    }

    const tenant = await this.prisma.tenant.findUnique({
      where: { id: tenantId },
      select: { stripeCustomerId: true, stripeSubscriptionId: true },
    });
    if (!tenant || tenant.stripeCustomerId !== customerId) {
      throw new Error('Stripe customer is not reconciled with the canonical tenant.');
    }
    if (tenant.stripeSubscriptionId && tenant.stripeSubscriptionId !== subscriptionId) {
      throw new Error('Stripe subscription conflicts with the canonical tenant subscription.');
    }

    const priceId = subscription.items.data[0]?.price.id;
    let plan: TenantPlan = TenantPlan.ESSENTIAL;
    let subscriptionOfferName: string | null = null;
    let authorizedOffer: Pick<BillingOffer, 'plan' | 'displayName' | 'trialPeriodDays'> | null = null;
    let priceError: Error | null = null;
    let paidLatestInvoice = false;
    let invoiceError: Error | null = null;
    if (subscription.status === 'active') {
      try {
        paidLatestInvoice = await this.hasPaidLatestInvoice(subscription, customerId);
      } catch (error) {
        invoiceError = error instanceof Error ? error : new Error('Unable to validate the latest Stripe invoice.');
      }
    }
    const mayGrantAccess = subscription.status === 'trialing' || (subscription.status === 'active' && paidLatestInvoice);
    if (mayGrantAccess) {
      try {
        if (subscription.items.data.length !== 1) {
          throw new UnapprovedStripePriceError('Stripe subscription has an unsupported number of price items.');
        }
        authorizedOffer = await this.mapPriceToTenantOffer(priceId);
        if (!authorizedOffer) {
          throw new UnapprovedStripePriceError('Stripe subscription price is not mapped to an approved offer.');
        }
        if (subscription.status === 'trialing' && authorizedOffer.trialPeriodDays <= 0) {
          throw new UnapprovedStripePriceError('Stripe trial does not match an offer with an approved trial.');
        }
        plan = authorizedOffer.plan;
        subscriptionOfferName = authorizedOffer.displayName;
      } catch (error) {
        if (!(error instanceof UnapprovedStripePriceError)) {
          throw error;
        }
        priceError = error;
      }
    }
    const updated = await this.prisma.tenant.updateMany({
      where: {
        id: tenantId,
        stripeCustomerId: customerId,
        OR: [{ stripeSubscriptionId: null }, { stripeSubscriptionId: subscriptionId }],
      },
      data: {
        plan,
        subscriptionOfferName: priceError ? null : subscriptionOfferName,
        stripeSubscriptionId: subscriptionId,
        subscriptionStatus: subscription.status,
        cancelAtPeriodEnd: subscription.status === 'active' && Boolean(subscription.cancel_at_period_end),
        currentPeriodEnd: mayGrantAccess && !priceError
          ? this.resolveCurrentPeriodEnd(subscription)
          : null,
      },
    });
    if (updated.count !== 1) throw new Error('Canonical Stripe tenant link changed during reconciliation.');
    if (invoiceError) throw invoiceError;
    if (priceError) throw priceError;
    if (subscription.status === 'active' && !paidLatestInvoice) {
      this.logger.warn(`Stripe subscription ${subscriptionId} remains without CRM access until its latest invoice is paid.`);
    }
    this.logger.log(`Tenant ${tenantId} billing projection updated from subscription ${subscriptionId}.`);
    return tenantId;
  }

  async createBillingPortalSession(customerId: string, returnUrl: string): Promise<Stripe.BillingPortal.Session> {
    const session = await this.stripe.billingPortal.sessions.create({
      customer: customerId,
      return_url: returnUrl,
    });
    return session;
  }
}
