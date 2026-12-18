'use client';

import { useState } from 'react';
import { Button, Badge } from '@flowforge/ui';
import { useI18n } from '@/providers/i18n-provider';
import { Calendar, Check, X, Loader2 } from 'lucide-react';
import { CalendarProvider } from '@flowforge/api/modules/calendar/calendar.types';

export { CalendarProvider };

export interface CalendarConnection {
  id: string;
  provider: CalendarProvider;
  expiresAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

interface ProviderCardProps {
  provider: CalendarProvider;
  connection: CalendarConnection | null;
  onConnect: () => void;
  onRevoke: () => void;
  isConnecting: boolean;
  isRevoking: boolean;
}

export function ProviderCard({
  provider,
  connection,
  onConnect,
  onRevoke,
  isConnecting,
  isRevoking,
}: ProviderCardProps) {
  const { t } = useI18n();

  const providerInfo = {
    GOOGLE: {
      name: t('calendar.providers.google'),
      icon: '🔵',
      color: 'bg-blue-50 border-blue-200',
      description: t('calendar.integration.googleDescription'),
    },
    OUTLOOK: {
      name: t('calendar.providers.outlook'),
      icon: '🔷',
      color: 'bg-indigo-50 border-indigo-200',
      description: t('calendar.integration.outlookDescription'),
    },
  };

  const info = providerInfo[provider];
  const isConnected = !!connection;
  const isExpired = connection?.expiresAt
    ? new Date(connection.expiresAt) < new Date()
    : false;

  return (
    <div className="rounded-[3px] border border-brand-border bg-brand-surface p-6 shadow-sm">
      {/* Header */}
      <div className="flex items-start justify-between mb-4">
        <div className="flex items-center gap-3">
          <div className="text-3xl">{info.icon}</div>
          <div>
            <h3 className="text-lg font-semibold text-brand-foreground">
              {info.name}
            </h3>
            <p className="text-sm text-brand-muted">{info.description}</p>
          </div>
        </div>

        {/* Status Badge */}
        {isConnected && (
          <Badge variant={isExpired ? "destructive" : "success"}>
            {isExpired ? t('calendar.status.expired') : t('calendar.status.connected')}
          </Badge>
        )}
      </div>

      {/* Connection Info */}
      {isConnected && (
        <div className="mb-4 p-3 bg-brand-surface-muted rounded-[3px] border border-brand-border-subtle">
          <div className="flex items-center gap-2 text-sm text-brand-muted mb-1">
            <Calendar className="h-4 w-4" />
            <span className="font-medium text-brand-foreground">
              {t('calendar.integration.connectedSince')}:
            </span>
            <span className="font-mono text-xs">
              {new Date(connection.createdAt).toLocaleDateString()}
            </span>
          </div>
          {connection.expiresAt && (
            <div className="text-sm text-brand-muted">
              <span className="font-medium text-brand-foreground">
                {t('calendar.integration.expiresAt')}:
              </span>{' '}
              <span className="font-mono text-xs">
                {new Date(connection.expiresAt).toLocaleDateString()}
              </span>
            </div>
          )}
        </div>
      )}

      {/* Actions */}
      <div className="flex gap-3">
        {!isConnected ? (
          <Button
            onClick={onConnect}
            disabled={isConnecting}
            className="flex-1"
          >
            {isConnecting ? (
              <>
                <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                {t('calendar.actions.connecting')}
              </>
            ) : (
              <>
                <Check className="h-4 w-4 mr-2" />
                {t('calendar.actions.connect')}
              </>
            )}
          </Button>
        ) : (
          <>
            {isExpired && (
              <Button
                onClick={onConnect}
                disabled={isConnecting}
                variant="primary"
                className="flex-1"
              >
                {isConnecting ? (
                  <>
                    <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                    {t('calendar.actions.reconnecting')}
                  </>
                ) : (
                  <>
                    <Check className="h-4 w-4 mr-2" />
                    {t('calendar.actions.reconnect')}
                  </>
                )}
              </Button>
            )}
            <Button
              onClick={onRevoke}
              disabled={isRevoking}
              variant="destructive"
              className="flex-1"
            >
              {isRevoking ? (
                <>
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  {t('calendar.actions.revoking')}
                </>
              ) : (
                <>
                  <X className="h-4 w-4 mr-2" />
                  {t('calendar.actions.revoke')}
                </>
              )}
            </Button>
          </>
        )}
      </div>
    </div>
  );
}
