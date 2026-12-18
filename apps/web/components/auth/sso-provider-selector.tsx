'use client';

import { trpc } from '@/lib/trpc';
import { Button } from '@flowforge/ui';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@flowforge/ui';
import { Shield, Loader2 } from 'lucide-react';
import { SSOLoginButton } from './sso-login-button';

interface SSOProviderSelectorProps {
  tenantSlug?: string;
  onProviderSelect?: (provider: string) => void;
}

export function SSOProviderSelector({ tenantSlug, onProviderSelect }: SSOProviderSelectorProps) {
  // Fetch tenant from current context
  const { data: tenantData } = trpc.tenant.getTenant.useQuery();
  const tenantId = tenantData?.tenant?.id ?? null;

  const { data: providers, isLoading } = trpc.sso.getProviders.useQuery(
    undefined,
    { enabled: !!tenantId }
  );

  if (isLoading) {
    return (
      <Card>
        <CardContent className="py-8 flex justify-center">
          <Loader2 className="h-6 w-6 animate-spin text-brand-muted" />
        </CardContent>
      </Card>
    );
  }

  if (!providers || providers.length === 0) {
    return null;
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <span className="bg-background px-2 text-muted-foreground">
            Or continue with your provider&apos;s SSO
          </span>
        </CardTitle>
        <CardDescription>
          Sign in using your organization&apos;s identity provider
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {providers.map((provider) => (
          <SSOLoginButton
            key={provider.id}
            tenantId={tenantId || undefined}
            provider={provider.provider as any}
            className="w-full"
          />
        ))}
      </CardContent>
    </Card >
  );
}
