import type { PrismaClient } from '@prisma/client';
import type { IncomingMessage } from 'http';

type TenantRecord = Awaited<ReturnType<PrismaClient['tenant']['findUnique']>>;

export type ResolveTenantResult = {
  tenant: TenantRecord;
  source: 'custom-domain' | 'subdomain' | 'none';
};

const getHostFromRequest = (req: IncomingMessage): string | null => {
  const forwardedHost = req.headers['x-forwarded-host'];
  if (Array.isArray(forwardedHost)) {
    return forwardedHost[0]?.toLowerCase() ?? null;
  }

  if (typeof forwardedHost === 'string') {
    return forwardedHost.toLowerCase();
  }

  const host = req.headers.host;
  if (Array.isArray(host)) {
    return host[0]?.toLowerCase() ?? null;
  }

  return typeof host === 'string' ? host.toLowerCase() : null;
};

const stripPort = (value: string): string => value.split(':')[0] ?? value;

const extractSubdomain = (host: string, appDomain: string): string | null => {
  if (!host || !appDomain) {
    return null;
  }

  const normalizedHost = stripPort(host);
  if (normalizedHost === appDomain) {
    return null;
  }

  if (!normalizedHost.endsWith(appDomain)) {
    return null;
  }

  const candidate = normalizedHost.slice(0, normalizedHost.length - appDomain.length);
  const trimmed = candidate.replace(/\.$/, '');

  return trimmed || null;
};

export async function resolveTenantFromRequest(
  req: IncomingMessage,
  prisma: PrismaClient,
): Promise<ResolveTenantResult> {
  const host = getHostFromRequest(req);
  if (!host) {
    return { tenant: null, source: 'none' };
  }

  const appDomain = process.env.APP_DOMAIN?.toLowerCase() ?? '';
  const normalizedHost = stripPort(host);

  const tenantFromCustomDomain = await prisma.tenantDomain.findUnique({
    where: { domain: normalizedHost },
    include: { tenant: true },
  });

  if (tenantFromCustomDomain?.tenant) {
    return { tenant: tenantFromCustomDomain.tenant, source: 'custom-domain' };
  }

  if (appDomain) {
    const subdomain = extractSubdomain(normalizedHost, appDomain);

    if (subdomain) {
      const tenantFromSubdomain = await prisma.tenant.findUnique({
        where: { slug: subdomain },
      });

      if (tenantFromSubdomain) {
        return { tenant: tenantFromSubdomain, source: 'subdomain' };
      }
    }
  }

  return { tenant: null, source: 'none' };
}
