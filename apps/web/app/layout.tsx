import './globals.css';

export const dynamic = 'force-dynamic';

import type { ReactNode } from 'react';
import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { AppProviders } from '@/providers/app-providers';
import { AppShell } from '@/components/layout/app-shell';
import { translations, type Locale, type TranslationTree } from '@/lib/i18n/translations';
import { createServerTrpcClient } from '@/lib/server/trpc-client';
import { auth } from "@/auth"
import { buildBrandingCss, type BrandingTheme } from '@/lib/branding';
import { buildNavigationState } from '@/lib/navigation';
import { resolveLocale, type AppBootstrapData, type TenantBootstrap } from '@/lib/app-config';
import type { UserRole } from '@/lib/permissions';

const DEFAULT_LOCALE: Locale = 'en';

function extractMeta(locale: Locale) {
  const metaNode: TranslationTree | string | undefined = translations[locale]?.meta;
  if (!metaNode || typeof metaNode === 'string') {
    return {};
  }

  const title = metaNode.title;
  const description = metaNode.description;

  return {
    title: typeof title === 'string' ? title : undefined,
    description: typeof description === 'string' ? description : undefined,
  };
}

const defaultMeta = extractMeta(DEFAULT_LOCALE);

export const metadata: Metadata = {
  title: defaultMeta.title ?? 'Ciberforge | CRM & Automation',
  description: defaultMeta.description ?? 'Modern CRM and workflow automation platform.',
};

export default async function RootLayout({
  children,
}: {
  children: ReactNode;
}) {
  let tenant: Record<string, any> | null = null;
  let brandingCss: string | null = null;
  let userRole: UserRole | null = null;
  let userLanguage: string | null = null;
  const requestHeaders = await headers();
  const browserLocale = resolveLocale(requestHeaders.get('accept-language'));
  let locale: Locale = browserLocale ?? DEFAULT_LOCALE;
  let preferBrowserLocale = true;
  let navigation = buildNavigationState({ locale });

  const session = await auth();
  const trpc = await createServerTrpcClient(session);

  try {
    if (session?.user) {
      const response = await trpc.tenant.getTenant.query();
      tenant = response?.tenant ?? null;
      userRole = response?.userRole ?? null;
      userLanguage = response?.userLanguage ?? null;
      if (userLanguage) {
        locale = resolveLocale(userLanguage);
        preferBrowserLocale = false;
      } else {
        // Browser locale is resolved on the client when user has no explicit preference.
        preferBrowserLocale = true;
      }
      const theme = (tenant?.theme ?? null) as BrandingTheme | null;
      if (theme && Object.keys(theme).length > 0) {
        brandingCss = buildBrandingCss(theme);
      }
      navigation = buildNavigationState({
        locale,
        tenantPlan: tenant?.plan,
        userRole,
      });
    }
  } catch (error: any) {
    // Silently handle UNAUTHORIZED errors during SSR (expected when no valid session)
    if (error?.data?.code !== 'UNAUTHORIZED') {
      console.error('[RootLayout] Failed to resolve tenant branding on server', error);
    }
  }

  const companyDescription =
    tenant?.companyOverview && tenant.companyOverview.length > 0
      ? tenant.companyOverview.slice(0, 200)
      : undefined;

  const bootstrapTenant: TenantBootstrap | null = tenant
    ? {
      id: tenant.id,
      name: tenant.name ?? null,
      plan: tenant.plan ?? null,
      language: tenant.language ?? null,
      theme: tenant.theme ?? null,
    }
    : null;

  const bootstrapData: AppBootstrapData = {
    locale,
    preferBrowserLocale,
    userRole,
    tenant: bootstrapTenant,
    navigation,
  };

  return (
    <html
      lang={locale}
      suppressHydrationWarning
      data-tenant-id={tenant?.id ?? undefined}
      data-tenant-plan={tenant?.plan ?? undefined}
    >
      <head>
        {brandingCss ? <style id="tenant-branding" dangerouslySetInnerHTML={{ __html: brandingCss }} /> : null}
        {tenant?.name ? <meta name="application-name" content={tenant.name} /> : null}
        {companyDescription ? <meta name="description" content={companyDescription} /> : null}
      </head>
      <body
        className="min-h-screen bg-background font-sans antialiased"
        data-tenant-name={tenant?.name ?? undefined}
      >
        <AppProviders bootstrap={bootstrapData}>
          <AppShell>{children}</AppShell>
        </AppProviders>
      </body>
    </html>
  );
}
