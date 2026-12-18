'use client';

import { useState, useEffect } from 'react';
import { useI18n } from '@/providers/i18n-provider';
import { Button } from '@flowforge/ui';
import { Card } from '@flowforge/ui';
import { Power, PowerOff, AlertCircle, CheckCircle, RefreshCw } from 'lucide-react';

interface ActivateWebhookButtonProps {
  active: boolean;
  hasToken: boolean;
  onActivate: () => Promise<void>;
  onDeactivate: () => Promise<void>;
  isActivating: boolean;
  isDeactivating: boolean;
  activateError?: string;
  deactivateError?: string;
}

/**
 * Botão para ativar/desativar webhook do Telegram
 */
export function ActivateWebhookButton({
  active,
  hasToken,
  onActivate,
  onDeactivate,
  isActivating,
  isDeactivating,
  activateError,
  deactivateError,
}: ActivateWebhookButtonProps) {
  const { t } = useI18n();
  const [localSuccess, setLocalSuccess] = useState(false);

  useEffect(() => {
    if (!isActivating && !isDeactivating && !activateError && !deactivateError) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- intentional state sync from external data source
      setLocalSuccess(true);
      const timer = setTimeout(() => setLocalSuccess(false), 3000);
      return () => clearTimeout(timer);
    }
  }, [isActivating, isDeactivating, activateError, deactivateError]);

  const handleClick = async () => {
    setLocalSuccess(false);
    if (active) {
      await onDeactivate();
    } else {
      await onActivate();
    }
  };

  const isLoading = isActivating || isDeactivating;
  const error = activateError || deactivateError;

  return (
    <Card className="p-6">
      <div className="space-y-4">
        <div>
          <h2 className="text-lg font-semibold text-brand-foreground mb-2">
            {t('telegram.webhook.actions')}
          </h2>
          <p className="text-sm text-brand-muted">
            {active
              ? t('telegram.webhook.deactivateDescription')
              : t('telegram.webhook.activateDescription')}
          </p>
        </div>

        {/* Mensagem de sucesso */}
        {localSuccess && !error && (
          <div className="flex items-center gap-2 p-3 bg-green-50 dark:bg-green-950/20 border border-green-200 dark:border-green-800 rounded-lg">
            <CheckCircle className="h-4 w-4 text-green-600 dark:text-green-400" />
            <p className="text-sm text-green-800 dark:text-green-200">
              {active
                ? t('telegram.messages.webhookActivated')
                : t('telegram.messages.webhookDeactivated')}
            </p>
          </div>
        )}

        {/* Mensagem de erro */}
        {error && (
          <div className="flex items-center gap-2 p-3 bg-red-50 dark:bg-red-950/20 border border-red-200 dark:border-red-800 rounded-lg">
            <AlertCircle className="h-4 w-4 text-red-600 dark:text-red-400" />
            <p className="text-sm text-red-800 dark:text-red-200">{error}</p>
          </div>
        )}

        {/* Aviso se não tem token */}
        {!hasToken && (
          <div className="flex items-center gap-2 p-3 bg-yellow-50 dark:bg-yellow-950/20 border border-yellow-200 dark:border-yellow-800 rounded-lg">
            <AlertCircle className="h-4 w-4 text-yellow-600 dark:text-yellow-400" />
            <p className="text-sm text-yellow-800 dark:text-yellow-200">
              {t('telegram.webhook.noTokenWarning')}
            </p>
          </div>
        )}

        <div className="flex justify-end gap-3">
          {active ? (
            <>
              <Button
                onClick={async () => {
                  setLocalSuccess(false);
                  await onDeactivate();
                  await onActivate();
                }}
                disabled={isLoading || !hasToken}
                variant="outline"
                className="gap-2"
              >
                {isLoading ? (
                  <>
                    <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-current"></div>
                    {t('telegram.webhook.restarting')}
                  </>
                ) : (
                  <>
                    <RefreshCw className="h-4 w-4" />
                    {t('telegram.webhook.restartButton')}
                  </>
                )}
              </Button>
              <Button
                onClick={handleClick}
                disabled={isLoading || !hasToken}
                variant="secondary"
                className="gap-2 bg-destructive text-destructive-foreground hover:bg-destructive/90"
              >
                {isDeactivating ? (
                  <>
                    <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white"></div>
                    {t('telegram.webhook.deactivating')}
                  </>
                ) : (
                  <>
                    <PowerOff className="h-4 w-4" />
                    {t('telegram.webhook.deactivateButton')}
                  </>
                )}
              </Button>
            </>
          ) : (
            <Button
              onClick={handleClick}
              disabled={isLoading || !hasToken}
              className="gap-2"
            >
              {isActivating ? (
                <>
                  <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white"></div>
                  {t('telegram.webhook.activating')}
                </>
              ) : (
                <>
                  <Power className="h-4 w-4" />
                  {t('telegram.webhook.activateButton')}
                </>
              )}
            </Button>
          )}
        </div>
      </div>
    </Card>
  );
}
