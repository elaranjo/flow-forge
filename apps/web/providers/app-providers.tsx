'use client';

import { useState, type ReactNode } from 'react';
import {
  QueryClient,
  QueryClientProvider,
  QueryCache,
  MutationCache,
} from '@tanstack/react-query';
import { SessionProvider } from 'next-auth/react';
import { ToastProvider } from '@flowforge/ui';

import { trpc, createTRPCClient } from '@/lib/trpc';
import { BrandingProvider } from './branding-provider';
import { I18nProvider } from './i18n-provider';
import { PermissionsProvider } from './permissions-provider';
import { NavigationProvider } from './navigation-provider';
import { ThemeProvider } from './theme-provider';
import type { AppBootstrapData } from '@/lib/app-config';
import { notify } from '@/lib/notification-service';
import { AppToaster } from '@/components/ui/app-toaster';

function createConfiguredQueryClient(): QueryClient {
  return new QueryClient({
    queryCache: new QueryCache({
      onError: (error, query) => {
        const meta = query.meta as { suppressErrorToast?: boolean } | undefined;
        if (meta?.suppressErrorToast) {
          return;
        }
        // Don't show toast for expected 401 on initial unauthenticated SSR hydration
        const err = error as any;
        if (err?.data?.code === 'UNAUTHORIZED' && query.queryKey?.[0] === 'tenant') {
          return;
        }
        notify.error(error);
      },
    }),
    mutationCache: new MutationCache({
      onError: (error, _variables, _context, mutation) => {
        const meta = mutation.meta as { suppressErrorToast?: boolean } | undefined;
        if (meta?.suppressErrorToast) {
          return;
        }
        notify.error(error);
      },
    }),
    defaultOptions: {
      queries: {
        retry: (failureCount, error: any) => {
          // Do not retry 4xx errors
          if (
            error?.data?.code === 'UNAUTHORIZED' ||
            error?.data?.code === 'FORBIDDEN' ||
            error?.data?.code === 'NOT_FOUND'
          ) {
            return false;
          }
          return failureCount < 2;
        },
        refetchOnWindowFocus: false,
      },
      mutations: {
        retry: false,
      },
    },
  });
}

function TRPCProviderWithAuth({ children }: { children: ReactNode }) {
  const [queryClient] = useState(() => createConfiguredQueryClient());
  const [trpcClient] = useState(() => createTRPCClient());

  return (
    <trpc.Provider client={trpcClient} queryClient={queryClient}>
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    </trpc.Provider>
  );
}

export function AppProviders({
  children,
  bootstrap,
}: {
  children: ReactNode;
  bootstrap: AppBootstrapData;
}) {
  const initialTheme = bootstrap.tenant?.theme ?? null;

  return (
    <SessionProvider>
      <ThemeProvider>
        <I18nProvider
          initialLocale={bootstrap.locale}
          preferBrowserLocale={bootstrap.preferBrowserLocale}
        >
          <PermissionsProvider initialRole={bootstrap.userRole}>
            <NavigationProvider initialState={bootstrap.navigation}>
              <TRPCProviderWithAuth>
                {/* O provedor de marca deve vir antes dos componentes que usam as classes */}
                <BrandingProvider initialTheme={initialTheme}>
                  <ToastProvider>
                    {children}
                    <AppToaster />
                  </ToastProvider>
                </BrandingProvider>
              </TRPCProviderWithAuth>
            </NavigationProvider>
          </PermissionsProvider>
        </I18nProvider>
      </ThemeProvider>
    </SessionProvider>
  );
}
