import { useEffect, useRef, useState } from 'react';
import { trpc } from '@/lib/trpc';

type RolesCacheState = {
  data: any[] | null;
  isLoading: boolean;
  error: Error | null;
  lastFetch: number | null;
};

const rolesCache = {
  data: null as any[] | null,
  lastFetch: null as number | null,
};

export function useRolesCache() {
  const [cacheState, setCacheState] = useState<RolesCacheState>({
    data: rolesCache.data,
    isLoading: rolesCache.data === null,
    error: null,
    lastFetch: rolesCache.lastFetch,
  });

  const utils = trpc.useUtils();
  const { data: freshRoles, isLoading, error } = trpc.users.listCustomRoles.useQuery(undefined, {
    enabled: rolesCache.data === null,
  });

  useEffect(() => {
    if (freshRoles && rolesCache.data === null) {
      rolesCache.data = freshRoles;
      rolesCache.lastFetch = Date.now();
      // eslint-disable-next-line react-hooks/set-state-in-effect -- intentional state sync from external data source
      setCacheState({
        data: freshRoles,
        isLoading: false,
        error: null,
        lastFetch: rolesCache.lastFetch,
      });
    }
  }, [freshRoles]);

  useEffect(() => {
    if (error) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- intentional state sync from external data source
      setCacheState((prev) => ({
        ...prev,
        error: error as unknown as Error,
        isLoading: false,
      }));
    }
  }, [error]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- intentional state sync from external data source
    setCacheState((prev) => ({
      ...prev,
      isLoading,
    }));
  }, [isLoading]);

  const invalidateCache = () => {
    rolesCache.data = null;
    rolesCache.lastFetch = null;
    setCacheState({
      data: null,
      isLoading: true,
      error: null,
      lastFetch: null,
    });
    utils.users.listCustomRoles.invalidate();
  };

  return {
    roles: cacheState.data || [],
    isLoading: cacheState.isLoading,
    error: cacheState.error,
    lastFetch: cacheState.lastFetch,
    invalidateCache,
  };
}
