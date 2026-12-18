'use client';

import { useState } from 'react';
import { Button } from '@flowforge/ui';
import { Building2, Loader2 } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { getApiBaseUrl } from '@/lib/env';

interface SSOLoginButtonProps {
  tenantId?: string;
  provider?: 'SAML' | 'OAUTH2' | 'OIDC' | 'GOOGLE' | 'AZURE_AD' | 'OKTA';
  className?: string;
}

export function SSOLoginButton({ tenantId, provider = 'SAML', className }: SSOLoginButtonProps) {
  const [isLoading, setIsLoading] = useState(false);
  const router = useRouter();

  const handleSSOLogin = async () => {
    if (!tenantId) {
      console.error('Tenant ID is required for SSO login');
      return;
    }

    setIsLoading(true);

    try {
      // Redirect to SSO login endpoint
      const apiUrl = getApiBaseUrl();
      window.location.href = `${apiUrl}/auth/sso/saml/login?tenant=${tenantId}`;
    } catch (error) {
      console.error('SSO login error:', error);
      setIsLoading(false);
    }
  };

  return (
    <Button
      onClick={handleSSOLogin}
      variant="outline"
      className={className}
      disabled={isLoading || !tenantId}
    >
      {isLoading ? (
        <>
          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          Redirecting...
        </>
      ) : (
        <>
          <Building2 className="mr-2 h-4 w-4" />
          Sign in with SSO
        </>
      )}
    </Button>
  );
}
