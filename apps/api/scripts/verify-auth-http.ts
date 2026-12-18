import 'dotenv/config';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';

async function main(): Promise<void> {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl || !['localhost', '127.0.0.1'].includes(new URL(databaseUrl).hostname)) {
    throw new Error('Auth HTTP probe requires a local database.');
  }
  if (process.env.RESEND_API_KEY) {
    throw new Error('Auth HTTP probe must not send a real email.');
  }

  const apiUrl = process.env.AUTH_PROBE_API_URL || 'http://localhost:3006';
  if (!['localhost', '127.0.0.1'].includes(new URL(apiUrl).hostname)) {
    throw new Error('Auth HTTP probe requires a local API.');
  }

  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: databaseUrl }) });
  const email = `http-probe-${randomUUID().slice(0, 12)}@example.invalid`;
  const password = 'ProbePassword123!';
  let tenantId: string | undefined;

  try {
    const register = await fetch(`${apiUrl}/auth/register`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password, name: 'HTTP Probe' }),
    });
    const registration = await register.json() as { user?: { tenantId: string }; emailDelivery?: string };
    assert.equal(register.status, 201);
    assert.equal(registration.emailDelivery, 'FAILED');
    tenantId = registration.user?.tenantId;
    assert.ok(tenantId);

    const login = await fetch(`${apiUrl}/auth/login`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    assert.equal(login.status, 403);

    const resend = await fetch(`${apiUrl}/auth/resend-verification`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email }),
    });
    assert.equal(resend.status, 200);

    const rejectedTenantAssignment = await fetch(`${apiUrl}/auth/register`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: `other-${email}`, password, name: 'HTTP Probe', tenantId }),
    });
    assert.equal(rejectedTenantAssignment.status, 400);
    console.log('PASS: local HTTP registration reports email failure, pending login is denied, resend is public, and tenant assignment is rejected.');
  } finally {
    await prisma.user.deleteMany({ where: { email } });
    if (tenantId) await prisma.tenant.delete({ where: { id: tenantId } });
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
