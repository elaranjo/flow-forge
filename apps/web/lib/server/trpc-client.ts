import { auth } from '@/auth';
import { getApiBaseUrl } from '@/lib/env';
import { createTRPCProxyClient, httpBatchLink } from '@trpc/client';
import type { AppRouter } from '@flowforge/api';
import superjson from 'superjson';

import type { Session } from 'next-auth';

export async function createServerTrpcClient(session?: Session | null) {
  const finalSession = session ?? await auth();

  return createTRPCProxyClient<AppRouter>({
    links: [
      httpBatchLink({
        transformer: superjson,
        url: `${getApiBaseUrl()}/trpc`,
        fetch: (input, init) => fetch(input, { ...init, cache: 'no-store' }),
        headers: async () => {
          if (finalSession?.accessToken) {
            return { Authorization: `Bearer ${finalSession.accessToken}` };
          }
          return {};
        },
      }),
    ],
  });
}
