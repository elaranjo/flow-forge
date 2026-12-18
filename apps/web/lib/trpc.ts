import { createTRPCReact } from '@trpc/react-query';
import { httpBatchLink, loggerLink } from '@trpc/client';
import { observable } from '@trpc/server/observable';
import { signOut } from 'next-auth/react';
import superjson from 'superjson';
import { getSession } from 'next-auth/react';
import { getApiBaseUrl } from '@/lib/env';
import type { AppRouter } from '@flowforge/api';

// ===== React client (CSR) =====
export const trpc = createTRPCReact<AppRouter>();
export type RouterOutputs = Record<string, any>;

function resolveTRPCBaseUrl(): string {
  const baseUrl = getApiBaseUrl();

  if (typeof window === 'undefined' || process.env.NODE_ENV === 'production') {
    return baseUrl;
  }

  try {
    const parsedBaseUrl = new URL(baseUrl);
    const isLocalHost =
      parsedBaseUrl.hostname === 'localhost' || parsedBaseUrl.hostname === '127.0.0.1';
    const isFrontendPort = new Set(['3000', '3001', '3007']).has(parsedBaseUrl.port);
    const matchesCurrentOrigin = parsedBaseUrl.origin === window.location.origin;

    if (isLocalHost && (isFrontendPort || matchesCurrentOrigin)) {
      const fallbackUrl = `${window.location.protocol}//${window.location.hostname}:3006`;

      // Intentional: surfaces client-side misconfigurations where the frontend origin is
      // incorrectly used as the API URL — helps developers catch environment issues early.
      console.warn(
        `[tRPC] Ignoring frontend origin "${baseUrl}" as API base URL. Falling back to ${fallbackUrl}.`,
      );

      return fallbackUrl;
    }
  } catch {
    // Ignore malformed URLs and let the caller fail naturally.
  }

  return baseUrl;
}

export function createTRPCClient() {
  const baseUrl = resolveTRPCBaseUrl();

    // Intentional: dev-only debug log to verify the resolved API base URL during local development.
    if (process.env.NODE_ENV === 'development') {
      // eslint-disable-next-line no-console
      console.log('[tRPC] baseUrl =', baseUrl);
    }

  const client = trpc.createClient({
    links: [
      loggerLink({ enabled: () => process.env.NODE_ENV === 'development' }),
      // Custom link to handle global errors (like 401)
      () =>
        ({ next, op }) => {
          return observable((observer) => {
            const unsubscribe = next(op).subscribe({
              next(result) {
                observer.next(result);
              },
              error(result) {
                // Check for 401 Unauthorized
                if (result.data?.httpStatus === 401) {
                  // Intentional: visible warning when a 401 response triggers automatic sign-out —
                  // provides transparency during debugging in the browser console.
                  console.warn('⚠️ Unauthorized (401) detected. Signing out...');
                  signOut({ callbackUrl: '/login' });
                }
                observer.error(result);
              },
              complete() {
                observer.complete();
              },
            });
            return unsubscribe;
          });
        },
      httpBatchLink({
        transformer: superjson,
        url: `${baseUrl}/trpc`,
        async headers() {
          try {
            const session = await getSession();
            if (session?.accessToken) {
              return { Authorization: `Bearer ${session.accessToken}` };
            }
            return {};
          } catch (error) {
            // Intentional: logs session-fetch failures so developers can diagnose auth issues
            // via the browser console (e.g. expired tokens, network errors).
            console.error('❌ Error getting session:', error);
            return {};
          }
        },
      }),
    ],
  });

  return client;
}
