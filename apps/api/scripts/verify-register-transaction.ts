import 'dotenv/config';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { AuthService } from '../src/modules/auth/auth.service';
import { PrismaService } from '../src/prisma/prisma.service';
import { PasswordService } from '../src/modules/auth/password.service';
import { JwtService } from '@nestjs/jwt';
import { ResendProvider } from '../src/modules/email/resend.provider';

async function main(): Promise<void> {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString || !['localhost', '127.0.0.1'].includes(new URL(connectionString).hostname)) {
    throw new Error('This probe may run only against a local PostgreSQL database.');
  }

  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });
  const marker = randomUUID().replace(/-/g, '').slice(0, 16);
  const email = `auth-probe-${marker}@example.invalid`;
  const failingSlug = `auth-probe-failure-${marker}`;
  let createdTenantId: string | undefined;

  try {
    await assert.rejects(
      prisma.$transaction(async (tx) => {
        await tx.tenant.create({ data: { name: 'Rollback probe', slug: failingSlug } });
        throw new Error('Injected failure between tenant and user creation');
      }),
      /Injected failure/,
    );
    assert.equal(await prisma.tenant.count({ where: { slug: failingSlug } }), 0);

    const auth = new AuthService(
      prisma as unknown as PrismaService,
      {
        validatePasswordStrength: async () => ({ isStrong: true, feedback: [], score: 4 }),
        hashPassword: async () => 'probe-hash',
        generateVerificationToken: () => randomUUID(),
      } as unknown as PasswordService,
      {} as JwtService,
      { send: async () => ({ success: false, error: 'Probe deliberately does not send email' }) } as unknown as ResendProvider,
    );

    const first = await auth.register({ email, name: 'Registration probe', password: 'ProbePassword123!' });
    createdTenantId = first.user.tenantId;
    await assert.rejects(auth.register({ email, name: 'Registration probe', password: 'ProbePassword123!' }));

    assert.equal(await prisma.user.count({ where: { email } }), 1);
    assert.equal(await prisma.tenant.count({ where: { id: createdTenantId } }), 1);
    console.log('PASS: injected transaction failure left no tenant; repeated registration left one tenant and one user.');
  } finally {
    await prisma.user.deleteMany({ where: { email } });
    if (createdTenantId) {
      await prisma.tenant.delete({ where: { id: createdTenantId } });
    }
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
