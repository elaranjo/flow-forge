'use client';
import * as React from 'react';
import { trpc } from '@/lib/trpc';
import { applyBrandingTheme } from '@/lib/branding';
import { useSession } from 'next-auth/react';

export function BrandingProvider({ 
  children, 
  initialTheme 
}: { 
  children: React.ReactNode;
  initialTheme?: Record<string, string> | null;
}) {
  const { data: session } = useSession();
  const { data } = trpc.tenant.getTenant.useQuery(undefined, {
    enabled: !!session?.user,
  });

  React.useEffect(() => {
    let theme: Record<string, string> | null = null;
    
    // Prioritize initial theme from server-side props
    if (initialTheme && Object.keys(initialTheme).length > 0) {
      theme = initialTheme;
    } else if (data?.tenant) {
      theme = (data.tenant.theme as Record<string, string> | null) ?? null;
    }

    // Apply theme on mount and whenever it changes
    if (theme && Object.keys(theme).length > 0) {
      applyBrandingTheme(theme);
    }
  }, [data, initialTheme]);

  return <>{children}</>;
}
