import type { IncomingMessage } from 'http';
import type { PrismaClient } from '@prisma/client';
import { createTRPCRouter, crmProcedure, protectedProcedure, type Context } from './trpc';
import * as businessMetrics from '../metrics/business-metrics';

const router = createTRPCRouter({
  account: protectedProcedure.query(() => 'account-ok'),
  billing: protectedProcedure.query(() => 'billing-ok'),
  crm: crmProcedure.query(() => 'crm-ok'),
});

function context(user: Record<string, unknown> | null, plan: 'ESSENTIAL' | 'PRO' = 'PRO'): Context {
  return {
    user,
    tenant: { id: 'tenant-1', plan },
    prisma: {} as PrismaClient,
    req: {} as IncomingMessage,
    domain: null,
  };
}

describe('tRPC account and CRM gates', () => {
  it('rejects a newly registered, unverified account even on an existing CRM plan', async () => {
    const gateMetric = jest.spyOn(businessMetrics, 'recordEmailVerificationGateBlock');
    const caller = router.createCaller(context({ id: 'user-1', role: 'ADMIN', tenantId: 'tenant-1', emailVerificationRequired: true, emailVerified: null }));
    await expect(caller.account()).rejects.toMatchObject({ code: 'FORBIDDEN' });
    expect(gateMetric).toHaveBeenCalledWith('trpc');
    await expect(caller.billing()).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(caller.crm()).rejects.toMatchObject({ code: 'FORBIDDEN' });
    gateMetric.mockRestore();
  });

  it('does not give an ESSENTIAL account CRM after email verification', async () => {
    const caller = router.createCaller(context({ id: 'user-1', role: 'ADMIN', tenantId: 'tenant-1', emailVerificationRequired: true, emailVerified: new Date() }, 'ESSENTIAL'));
    await expect(caller.account()).resolves.toBe('account-ok');
    await expect(caller.crm()).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });

  it('allows an eligible verified CRM account', async () => {
    const caller = router.createCaller(context({ id: 'user-1', role: 'ADMIN', tenantId: 'tenant-1', emailVerificationRequired: true, emailVerified: new Date() }));
    await expect(caller.crm()).resolves.toBe('crm-ok');
  });

  it('preserves a legacy account until audited enforcement is enabled', async () => {
    const caller = router.createCaller(context({ id: 'legacy-1', role: 'ADMIN', tenantId: 'tenant-1', emailVerificationRequired: false, emailVerified: null }));
    await expect(caller.crm()).resolves.toBe('crm-ok');
  });
});
