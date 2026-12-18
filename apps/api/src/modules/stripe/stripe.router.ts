// apps/api/src/modules/stripe/stripe.router.ts
import { ConfigService } from '@nestjs/config';
import { TRPCError } from '@trpc/server';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { z } from 'zod';
import { createTRPCRouter, protectedProcedure, tenantGuard } from '../../trpc/trpc';
import { INJECT_STRIPE_SERVICE } from '../../stripe/stripe.provider';
import { StripeOfferUnavailableError, StripeService } from '../../stripe/stripe.service';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class StripeRouter {
  private readonly logger = new Logger(StripeRouter.name);

  private activeCatalog(): { environment: 'test' | 'live'; catalogVersion: string } | null {
    const appEnvironment = this.configService.get<string>('APP_ENV');
    const environment = this.configService.get<string>('STRIPE_MODE');
    const catalogVersion = this.configService.get<string>('STRIPE_CATALOG_VERSION');
    if ((environment !== 'test' && environment !== 'live') || !catalogVersion) return null;

    const selfServiceEnabled = this.configService.get<string>('STRIPE_SELF_SERVICE_ENABLED') === 'true';
    const stagingTestCheckoutEnabled = this.configService.get<string>('STRIPE_STAGING_TEST_CHECKOUT_ENABLED') === 'true';
    const allowed = appEnvironment === 'production'
      ? environment === 'live' && selfServiceEnabled
      : appEnvironment === 'staging'
        ? environment === 'test' && stagingTestCheckoutEnabled
        : appEnvironment === 'development' || appEnvironment === 'test'
          ? environment === 'test' && selfServiceEnabled
          : false;

    if (!allowed) return null;
    return { environment, catalogVersion };
  }

  constructor(
    @Inject(INJECT_STRIPE_SERVICE)
    private readonly stripeService: StripeService,
    private readonly configService: ConfigService,
    private readonly prisma: PrismaService,
  ) {}

  createRouter() {
    const billingProcedure = protectedProcedure.use(tenantGuard).use(({ ctx, next }) => {
      if (ctx.user.role !== 'ADMIN' || ctx.user.tenantId !== ctx.tenant.id) {
        throw new TRPCError({ code: 'FORBIDDEN', message: 'Tenant billing administrator required.' });
      }
      return next({ ctx });
    });

    return createTRPCRouter({
      getBillingStatus: protectedProcedure.use(tenantGuard).query(async ({ ctx }) => {
        const [tenant, pendingCheckout] = await Promise.all([
          this.prisma.tenant.findUnique({
            where: { id: ctx.tenant.id },
            select: {
              plan: true,
              subscriptionOfferName: true,
              subscriptionStatus: true,
              currentPeriodEnd: true,
              cancelAtPeriodEnd: true,
              stripeCustomerId: true,
              stripeSubscriptionId: true,
            },
          }),
          this.prisma.billingCheckoutAttempt.findFirst({
            where: { tenantId: ctx.tenant.id, status: { in: ['CREATING', 'OPEN'] } },
            select: { status: true, createdAt: true },
          }),
        ]);
        if (!tenant) throw new TRPCError({ code: 'NOT_FOUND', message: 'Billing account is unavailable.' });
        return {
          plan: tenant.plan,
          subscriptionOfferName: tenant.subscriptionOfferName,
          subscriptionStatus: tenant.subscriptionStatus,
          currentPeriodEnd: tenant.currentPeriodEnd,
          cancelAtPeriodEnd: tenant.cancelAtPeriodEnd,
          hasStripeCustomer: Boolean(tenant.stripeCustomerId),
          hasSubscriptionLink: Boolean(tenant.stripeSubscriptionId),
          pendingCheckout,
          isBillingAdmin: ctx.user.role === 'ADMIN',
        };
      }),

      getOffers: protectedProcedure.use(tenantGuard).query(async () => {
        const catalog = this.activeCatalog();
        if (!catalog) return { available: false, offers: [] };

        const offers = await this.prisma.billingOffer.findMany({
          where: {
            ...catalog,
            enabled: true,
            approvedAt: { not: null },
            approvalReference: { not: null },
          },
          orderBy: [{ plan: 'asc' }, { billingInterval: 'asc' }, { billingIntervalCount: 'asc' }],
          select: {
            code: true,
            displayName: true,
            plan: true,
            billingInterval: true,
            billingIntervalCount: true,
            trialPeriodDays: true,
            currency: true,
            currencyExponent: true,
            unitAmount: true,
            firstInvoiceDiscountAmount: true,
            catalogVersion: true,
            stripePriceId: true,
            stripeCouponId: true,
          },
        });
        const verified = await Promise.allSettled(offers.map((offer) =>
          this.stripeService.assertOfferPrice(offer, catalog.environment),
        ));
        const visibleOffers = offers.flatMap((offer, index) => {
          if (verified[index].status !== 'fulfilled') {
            const result = verified[index];
            if (result.status === 'rejected' && !(result.reason instanceof StripeOfferUnavailableError)) {
              throw new TRPCError({ code: 'SERVICE_UNAVAILABLE', message: 'Não foi possível verificar os planos no momento. Tente novamente.' });
            }
            this.logger.warn(`Billing offer ${offer.code} is unavailable in Stripe.`);
            return [];
          }
          return [{
            code: offer.code,
            displayName: offer.displayName,
            plan: offer.plan,
            billingInterval: offer.billingInterval,
            billingIntervalCount: offer.billingIntervalCount,
            trialPeriodDays: offer.trialPeriodDays,
            currency: offer.currency,
            currencyExponent: offer.currencyExponent,
            unitAmount: offer.unitAmount,
            firstInvoiceDiscountAmount: offer.firstInvoiceDiscountAmount,
            catalogVersion: offer.catalogVersion,
          }];
        });
        return { available: visibleOffers.length > 0, offers: visibleOffers };
      }),

      createCheckoutSession: billingProcedure
        .input(
          z.object({
            offerCode: z.string().regex(/^[a-z0-9][a-z0-9-]{0,79}$/),
          }).strict(),
        )
        .mutation(async ({ input, ctx }) => {
          const catalog = this.activeCatalog();
          if (!catalog) {
            throw new TRPCError({ code: 'PRECONDITION_FAILED', message: 'A contratação ainda não está disponível. Entre em contato com o suporte.' });
          }

          const offer = await this.prisma.billingOffer.findUnique({
            where: {
              environment_code_catalogVersion: {
                environment: catalog.environment,
                code: input.offerCode,
                catalogVersion: catalog.catalogVersion,
              },
            },
          });
          if (!offer?.enabled || !offer.approvedAt || !offer.approvalReference || offer.plan === 'ESSENTIAL') {
            throw new TRPCError({ code: 'BAD_REQUEST', message: 'Offer is unavailable.' });
          }

          const successUrl = this.configService.get<string>('STRIPE_SUCCESS_URL');
          const cancelUrl = this.configService.get<string>('STRIPE_CANCEL_URL');

          if (!successUrl || !cancelUrl) {
            throw new TRPCError({
              code: 'INTERNAL_SERVER_ERROR',
              message: 'Stripe success or cancel URL not configured.',
            });
          }

          const checkoutCancelUrl = new URL(cancelUrl);
          checkoutCancelUrl.searchParams.set('checkout', 'cancelled');

          try {
            await this.stripeService.assertOfferPrice(offer, catalog.environment);
            const session = await this.stripeService.createTenantCheckoutSession(
              ctx.tenant.id,
              ctx.user.id,
              offer,
              successUrl,
              checkoutCancelUrl.toString(),
            );
            return { url: session.url };
          } catch (error) {
            this.logger.error('Error creating Stripe Checkout session', error instanceof Error ? error.stack : String(error));
            throw new TRPCError({
              code: 'INTERNAL_SERVER_ERROR',
              message: 'Failed to create Stripe Checkout session.',
              cause: error,
            });
          }
        }),

      createBillingPortalSession: billingProcedure
        .input(z.object({}).strict())
        .mutation(async ({ ctx }) => {
          const tenant = await this.prisma.tenant.findUnique({
            where: { id: ctx.tenant.id },
            select: { stripeCustomerId: true },
          });

          if (!tenant?.stripeCustomerId) {
            throw new TRPCError({
              code: 'BAD_REQUEST',
              message: 'Tenant does not have a reconciled Stripe customer.',
            });
          }

          const returnUrl = this.configService.get<string>('APP_URL'); // Or a more specific billing return URL
          if (!returnUrl) {
            throw new TRPCError({
              code: 'INTERNAL_SERVER_ERROR',
              message: 'APP_URL is not configured.',
            });
          }

          try {
            const session = await this.stripeService.createBillingPortalSession(
              tenant.stripeCustomerId,
              returnUrl,
            );
            return { url: session.url };
          } catch (error) {
            this.logger.error('Error creating Stripe Billing Portal session', error instanceof Error ? error.stack : String(error));
            throw new TRPCError({
              code: 'INTERNAL_SERVER_ERROR',
              message: 'Failed to create Stripe Billing Portal session.',
              cause: error,
            });
          }
        }),
    });
  }
}
