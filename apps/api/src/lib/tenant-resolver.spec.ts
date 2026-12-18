import type { IncomingMessage } from 'http';
import type { PrismaClient } from '@prisma/client';

import { resolveTenantFromRequest } from './tenant-resolver';

const createPrismaMock = (domainResult: unknown = null, tenantResult: unknown = null) => ({
  tenantDomain: { findUnique: jest.fn().mockResolvedValue(domainResult) },
  tenant: { findUnique: jest.fn().mockResolvedValue(tenantResult) },
}) as unknown as PrismaClient;

const createRequest = (headers: IncomingMessage['headers'] = {}) =>
  ({ headers } as IncomingMessage);

describe('resolveTenantFromRequest', () => {
  afterEach(() => {
    delete process.env.APP_DOMAIN;
  });

  it('returns none when there is no host header', async () => {
    const prisma = createPrismaMock();
    const result = await resolveTenantFromRequest(createRequest(), prisma);

    expect(result).toEqual({ tenant: null, source: 'none' });
    expect(prisma.tenantDomain.findUnique).not.toHaveBeenCalled();
    expect(prisma.tenant.findUnique).not.toHaveBeenCalled();
  });

  it('resolves a tenant by custom domain using x-forwarded-host as an array', async () => {
    const tenant = { id: 'custom' };
    const prisma = createPrismaMock({ tenant }, null);
    const request = createRequest({ 'x-forwarded-host': ['CUSTOM.DOMAIN.COM'] });

    const result = await resolveTenantFromRequest(request, prisma);

    expect(result).toEqual({ tenant, source: 'custom-domain' });
    expect(prisma.tenantDomain.findUnique).toHaveBeenCalledWith({
      where: { domain: 'custom.domain.com' },
      include: { tenant: true },
    });
    expect(prisma.tenant.findUnique).not.toHaveBeenCalled();
  });

  it('resolves a tenant by subdomain even when the host uses a port and mixed casing', async () => {
    process.env.APP_DOMAIN = 'flowforge.com';
    const tenant = { id: 'tenant-subdomain' };
    const prisma = createPrismaMock(null, tenant);
    const request = createRequest({ host: 'Tenant.FlowForge.com:8443' });

    const result = await resolveTenantFromRequest(request, prisma);

    expect(result).toEqual({ tenant, source: 'subdomain' });
    expect(prisma.tenantDomain.findUnique).toHaveBeenCalledWith({
      where: { domain: 'tenant.flowforge.com' },
      include: { tenant: true },
    });
    expect(prisma.tenant.findUnique).toHaveBeenCalledWith({
      where: { slug: 'tenant' },
    });
  });

  it('returns none when the host matches the configured app domain', async () => {
    process.env.APP_DOMAIN = 'flowforge.com';
    const prisma = createPrismaMock();
    const request = createRequest({ host: 'flowforge.com' });

    const result = await resolveTenantFromRequest(request, prisma);

    expect(result).toEqual({ tenant: null, source: 'none' });
    expect(prisma.tenantDomain.findUnique).toHaveBeenCalledWith({
      where: { domain: 'flowforge.com' },
      include: { tenant: true },
    });
    expect(prisma.tenant.findUnique).not.toHaveBeenCalled();
  });

  it('resolves a tenant by custom domain when x-forwarded-host is a string', async () => {
    const tenant = { id: 'custom-str' };
    const prisma = createPrismaMock({ tenant }, null);
    const request = createRequest({ 'x-forwarded-host': 'custom-string.flowforge.com' });

    const result = await resolveTenantFromRequest(request, prisma);

    expect(result).toEqual({ tenant, source: 'custom-domain' });
    expect(prisma.tenantDomain.findUnique).toHaveBeenCalledWith({
      where: { domain: 'custom-string.flowforge.com' },
      include: { tenant: true },
    });
  });
});
