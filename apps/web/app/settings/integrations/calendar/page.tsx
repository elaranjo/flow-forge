'use client';

import { useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { useSession } from 'next-auth/react';
import { useI18n } from '@/providers/i18n-provider';
import { trpc } from '@/lib/trpc';
import { useToast } from '@flowforge/ui';
import { ProviderCard, CalendarProvider, CalendarConnection } from './provider-card';
import { Calendar, Info } from 'lucide-react';

export default function CalendarIntegrationsPage() {
  const { t } = useI18n();
  const { toast } = useToast();
  const { data: session } = useSession();
  const [connectingProvider, setConnectingProvider] = useState<CalendarProvider | null>(null);
  const [revokingProvider, setRevokingProvider] = useState<CalendarProvider | null>(null);
  const searchParams = useSearchParams();

  // Fetch calendar connections
  const {
    data: connections,
    isLoading,
    refetch,
  } = trpc.calendar.getConnections.useQuery(undefined, {
    refetchOnWindowFocus: false,
  });

  // Create auth URL mutation
  const createAuthUrlMutation = trpc.calendar.createAuthUrl.useMutation({
    onSuccess: (data) => {
      window.location.href = data.authUrl;
    },
    onError: (error) => {
      toast({
        variant: 'error',
        title: t('calendar.errors.oauthFailed'),
        description: error.message,
      });
      setConnectingProvider(null);
    },
  });

  // Revoke connection mutation
  const revokeConnectionMutation = trpc.calendar.revokeConnection.useMutation({
    onSuccess: () => {
      toast({
        variant: 'success',
        title: t('calendar.messages.revokeSuccess'),
      });
      refetch();
      setRevokingProvider(null);
    },
    onError: (error) => {
      toast({
        variant: 'error',
        title: t('calendar.errors.revokeError'),
        description: error.message,
      });
      setRevokingProvider(null);
    },
  });

  const handleConnect = (provider: CalendarProvider) => {
    setConnectingProvider(provider);
    createAuthUrlMutation.mutate({ provider });
  };

  const handleRevoke = (provider: CalendarProvider) => {
    setRevokingProvider(provider);
    revokeConnectionMutation.mutate({ provider });
  };

  const getConnection = (provider: CalendarProvider): CalendarConnection | null => {
    return connections?.find((conn) => conn.provider === provider) || null;
  };

  useEffect(() => {
    const status = searchParams.get('status');
    const reason = searchParams.get('reason');

    if (!status) return;

    if (status === 'success') {
      toast({
        variant: 'success',
        title: t('calendar.messages.connectionSuccess'),
      });
      refetch();
    }

    if (status === 'error') {
      toast({
        variant: 'error',
        title: t('calendar.messages.connectionError'),
        description:
          reason === 'invalid_provider'
            ? t('calendar.errors.invalidProvider')
            : reason === 'invalid_params'
              ? t('calendar.errors.oauthFailed')
              : t('calendar.errors.oauthFailed'),
      });
    }
  }, [searchParams, refetch, t, toast]);

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-gray-900 mx-auto mb-4"></div>
          <p className="text-gray-600">{t('common.loading')}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto p-6">
      {/* Header */}
      <div className="mb-8">
        <div className="flex items-center gap-3 mb-2">
          <Calendar className="h-8 w-8 text-brand-primary" />
          <h1 className="text-3xl font-bold text-gray-900">
            {t('calendar.title')}
          </h1>
        </div>
        <p className="text-gray-600">{t('calendar.subtitle')}</p>
      </div>

      {/* Info Banner */}
      <div className="mb-6 p-4 bg-blue-50 border border-blue-200 rounded-lg flex items-start gap-3">
        <Info className="h-5 w-5 text-blue-600 flex-shrink-0 mt-0.5" />
        <div className="text-sm text-blue-900">
          <p className="font-medium mb-1">
            {t('calendar.integration.infoTitle')}
          </p>
          <p>{t('calendar.integration.infoDescription')}</p>
        </div>
      </div>

      {/* Provider Cards */}
      <div className="space-y-6">
        <ProviderCard
          provider={CalendarProvider.GOOGLE}
          connection={getConnection(CalendarProvider.GOOGLE)}
          onConnect={() => handleConnect(CalendarProvider.GOOGLE)}
          onRevoke={() => handleRevoke(CalendarProvider.GOOGLE)}
          isConnecting={connectingProvider === CalendarProvider.GOOGLE}
          isRevoking={revokingProvider === CalendarProvider.GOOGLE}
        />

        <ProviderCard
          provider={CalendarProvider.OUTLOOK}
          connection={getConnection(CalendarProvider.OUTLOOK)}
          onConnect={() => handleConnect(CalendarProvider.OUTLOOK)}
          onRevoke={() => handleRevoke(CalendarProvider.OUTLOOK)}
          isConnecting={connectingProvider === CalendarProvider.OUTLOOK}
          isRevoking={revokingProvider === CalendarProvider.OUTLOOK}
        />
      </div>

      {/* Help Section */}
      <div className="mt-8 p-6 bg-gray-50 rounded-lg border border-gray-200">
        <h3 className="text-lg font-semibold text-gray-900 mb-3">
          {t('calendar.integration.helpTitle')}
        </h3>
        <ul className="space-y-2 text-sm text-gray-600">
          <li className="flex items-start gap-2">
            <span className="text-brand-primary font-bold">•</span>
            <span>{t('calendar.integration.helpItem1')}</span>
          </li>
          <li className="flex items-start gap-2">
            <span className="text-brand-primary font-bold">•</span>
            <span>{t('calendar.integration.helpItem2')}</span>
          </li>
          <li className="flex items-start gap-2">
            <span className="text-brand-primary font-bold">•</span>
            <span>{t('calendar.integration.helpItem3')}</span>
          </li>
        </ul>
      </div>
    </div>
  );
}
