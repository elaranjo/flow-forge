'use client';

import { createContext, useContext, useMemo, type ReactNode } from 'react';

import type { NavigationState, ResolvedNavItem, IconKey } from '@/lib/navigation';

interface NavigationContextValue {
  items: ResolvedNavItem[];
  flat: Array<{ href: string; label: string; icon?: IconKey }>;
}

const NavigationContext = createContext<NavigationContextValue | null>(null);

export function NavigationProvider({
  children,
  initialState,
}: {
  children: ReactNode;
  initialState: NavigationState;
}) {
  const value = useMemo<NavigationContextValue>(() => {
    const items = initialState.items ?? [];
    const flat = items.flatMap((item) => {
      const children =
        item.children?.map((child) => ({
          href: child.href,
          label: child.label,
          icon: child.icon ?? item.icon,
        })) ?? [];

      return [{ href: item.href, label: item.label, icon: item.icon }, ...children];
    });

    return { items, flat };
  }, [initialState]);

  return <NavigationContext.Provider value={value}>{children}</NavigationContext.Provider>;
}

export function useNavigation() {
  const ctx = useContext(NavigationContext);
  if (!ctx) {
    throw new Error('NavigationProvider is missing in the component tree');
  }
  return ctx;
}
