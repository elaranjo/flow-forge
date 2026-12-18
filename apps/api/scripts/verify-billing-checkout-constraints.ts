import 'dotenv/config';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';

async function main(): Promise<void> {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString || !['localhost', '127.0.0.1'].includes(new URL(connectionString).hostname)) {
    throw new Error('This constraint probe may run only against local PostgreSQL.');
  }

  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });
  const tenantId = randomUUID();
  const firstId = randomUUID();
  const secondId = randomUUID();
  try {
    await prisma.tenant.create({ data: { id: tenantId, name: 'Billing constraint probe', slug: `billing-probe-${tenantId}` } });
    await prisma.billingCheckoutAttempt.create({
      data: { id: firstId, tenantId, stripePriceId: 'price_probe', status: 'CREATING', leaseUntil: new Date(Date.now() + 60_000) },
    });
    await assert.rejects(prisma.billingCheckoutAttempt.create({
      data: { id: secondId, tenantId, stripePriceId: 'price_probe', status: 'OPEN', leaseUntil: new Date(Date.now() + 60_000) },
    }), (error: unknown) => error instanceof Error && 'code' in error && error.code === 'P2002');

    await prisma.billingCheckoutAttempt.update({ where: { id: firstId }, data: { status: 'EXPIRED' } });
    await prisma.billingCheckoutAttempt.create({
      data: { id: secondId, tenantId, stripePriceId: 'price_probe', status: 'CREATING', leaseUntil: new Date(Date.now() + 60_000) },
    });
    assert.equal(await prisma.billingCheckoutAttempt.count({ where: { tenantId, status: { in: ['CREATING', 'OPEN'] } } }), 1);
    console.log('PASS: database prevents concurrent active checkouts and permits replacement after expiry.');
  } finally {
    await prisma.billingCheckoutAttempt.deleteMany({ where: { tenantId } });
    await prisma.tenant.deleteMany({ where: { id: tenantId } });
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : 'Billing constraint probe failed.');
  process.exitCode = 1;
});
