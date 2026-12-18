import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import Stripe from 'stripe';
import { assessLegacyStripeRemoteLink, planLegacyStripeLink, type RemoteLegacyCustomer } from '../src/stripe/legacy-link-plan';
import { reconcileLegacyStripeLink } from '../src/stripe/legacy-link-reconciliation';

type Mode = 'inventory' | 'verify' | 'apply';

function customerProof(customer: Stripe.Customer | Stripe.DeletedCustomer): RemoteLegacyCustomer {
  if (customer.deleted === true) {
    return { deleted: true, livemode: false, tenantId: null, userId: null };
  }
  return {
    deleted: false,
    livemode: customer.livemode,
    tenantId: customer.metadata.tenantId ?? null,
    userId: customer.metadata.userId ?? null,
  };
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const mode: Mode = args.includes('--apply') ? 'apply' : args.includes('--verify') ? 'verify' : 'inventory';
  if (args.some((arg) => !['--inventory', '--verify', '--apply'].includes(arg)) || args.length > 1) {
    throw new Error('Use exactly one of --inventory, --verify, or --apply.');
  }

  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error('DATABASE_URL is required.');
  const environment = process.env.STRIPE_MODE;
  const stripeKey = process.env.STRIPE_API_KEY;
  if (mode !== 'inventory' && (!stripeKey || !['test', 'live'].includes(environment ?? ''))) {
    throw new Error('STRIPE_API_KEY and STRIPE_MODE=test|live are required for verification.');
  }

  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });
  const stripe = mode === 'inventory' ? null : new Stripe(stripeKey!);
  const counts = {
    inspected: 0, empty: 0, ready: 0, reconciled: 0, conflict: 0,
    tenantsWithCustomerLink: 0, tenantsWithSubscriptionLink: 0,
    usersWithCustomerLink: 0, usersWithSubscriptionLink: 0,
  };
  let cursor: string | undefined;

  try {
    while (true) {
      const tenants = await prisma.tenant.findMany({
        take: 100,
        ...(cursor ? { skip: 1, cursor: { id: cursor } } : {}),
        orderBy: { id: 'asc' },
        select: {
          id: true, stripeCustomerId: true, stripeSubscriptionId: true,
          users: { select: { id: true, stripeCustomerId: true, stripeSubscriptionId: true } },
        },
      });
      if (!tenants.length) break;

      for (const tenant of tenants) {
        counts.inspected++;
        if (tenant.stripeCustomerId || tenant.users.some((user) => user.stripeCustomerId)) counts.tenantsWithCustomerLink++;
        if (tenant.stripeSubscriptionId || tenant.users.some((user) => user.stripeSubscriptionId)) counts.tenantsWithSubscriptionLink++;
        counts.usersWithCustomerLink += tenant.users.filter((user) => user.stripeCustomerId).length;
        counts.usersWithSubscriptionLink += tenant.users.filter((user) => user.stripeSubscriptionId).length;
        const plan = planLegacyStripeLink(tenant);
        if (!plan.customerId && !plan.subscriptionId && !plan.conflicts.length) {
          counts.empty++;
          continue;
        }

        const conflicts = [...plan.conflicts];
        if (mode !== 'inventory' && !conflicts.length && stripe && plan.customerId) {
          try {
            const customer = await stripe.customers.retrieve(plan.customerId);
            let subscriptionProof = null;
            if (plan.subscriptionId) {
              const subscription = await stripe.subscriptions.retrieve(plan.subscriptionId);
              const subscriptionCustomerId = typeof subscription.customer === 'string' ? subscription.customer : subscription.customer.id;
              subscriptionProof = {
                customerId: subscriptionCustomerId,
                livemode: subscription.livemode,
                tenantId: subscription.metadata.tenantId ?? null,
              };
            }
            conflicts.push(...assessLegacyStripeRemoteLink(
              tenant, plan, customerProof(customer), subscriptionProof, environment === 'live',
            ));
          } catch {
            conflicts.push('STRIPE_LOOKUP_FAILED');
          }

          const [otherTenant, otherUser] = await Promise.all([
            prisma.tenant.findFirst({
              where: {
                id: { not: tenant.id },
                OR: [
                  { stripeCustomerId: plan.customerId },
                  ...(plan.subscriptionId ? [{ stripeSubscriptionId: plan.subscriptionId }] : []),
                ],
              },
              select: { id: true },
            }),
            prisma.user.findFirst({
              where: {
                tenantId: { not: tenant.id },
                OR: [
                  { stripeCustomerId: plan.customerId },
                  ...(plan.subscriptionId ? [{ stripeSubscriptionId: plan.subscriptionId }] : []),
                ],
              },
              select: { id: true },
            }),
          ]);
          if (otherTenant || otherUser) conflicts.push('CROSS_TENANT_LINK');
        }

        if (conflicts.length) {
          counts.conflict++;
          console.log(`${tenant.id}: REVIEW ${[...new Set(conflicts)].join(',')}`);
          continue;
        }

        counts.ready++;
        if (mode === 'apply' && stripe && plan.customerId) {
          const result = await reconcileLegacyStripeLink({
            tenant,
            plan,
            expectedLivemode: environment === 'live',
            access: {
              retrieveCustomer: async (customerId) => {
                const customer = await stripe.customers.retrieve(customerId);
                if (customer.deleted === true) {
                  return { id: customerId, deleted: true, livemode: false, tenantId: null, userId: null, metadata: {} };
                }
                return {
                  id: customer.id,
                  deleted: false,
                  livemode: customer.livemode,
                  tenantId: customer.metadata.tenantId ?? null,
                  userId: customer.metadata.userId ?? null,
                  metadata: customer.metadata,
                };
              },
              retrieveSubscription: async (subscriptionId) => {
                const subscription = await stripe.subscriptions.retrieve(subscriptionId);
                return {
                  id: subscription.id,
                  customerId: typeof subscription.customer === 'string' ? subscription.customer : subscription.customer.id,
                  livemode: subscription.livemode,
                  tenantId: subscription.metadata.tenantId ?? null,
                  metadata: subscription.metadata,
                };
              },
              updateCustomerMetadata: async (customerId, metadata) => {
                await stripe.customers.update(customerId, { metadata });
              },
              updateSubscriptionMetadata: async (subscriptionId, metadata) => {
                await stripe.subscriptions.update(subscriptionId, { metadata });
              },
              updateCanonicalLinks: async (input) => {
                const updated = await prisma.tenant.updateMany({
                  where: {
                    id: input.tenantId,
                    stripeCustomerId: input.expectedCustomerId,
                    stripeSubscriptionId: input.expectedSubscriptionId,
                  },
                  data: { stripeCustomerId: input.customerId, stripeSubscriptionId: input.subscriptionId },
                });
                return updated.count;
              },
              readCanonicalLinks: (tenantId) => prisma.tenant.findUnique({
                where: { id: tenantId },
                select: { stripeCustomerId: true, stripeSubscriptionId: true },
              }),
            },
          });
          if (result.status === 'REVIEW') {
            counts.conflict++;
            console.log(`${tenant.id}: REVIEW ${[...new Set(result.conflicts)].join(',')}`);
            continue;
          }
          counts.reconciled++;
          console.log(`${tenant.id}: RECONCILED`);
        } else {
          console.log(`${tenant.id}: ${mode === 'inventory' ? 'CANDIDATE' : 'VERIFIED'}`);
        }
      }
      cursor = tenants[tenants.length - 1].id;
    }
  } finally {
    await prisma.$disconnect();
  }

  console.log(JSON.stringify({ mode, counts }));
  if (counts.conflict > 0 && mode !== 'inventory') process.exitCode = 2;
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : 'Reconciliation failed.');
  process.exitCode = 1;
});
