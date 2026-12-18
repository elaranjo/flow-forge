'use client';

import { useState } from 'react';
import { useI18n } from '@/providers/i18n-provider';
import { trpc } from '@/lib/trpc';
import { BotTokenForm } from './bot-token-form';
import { WebhookStatusCard } from './webhook-status-card';
import { ActivateWebhookButton } from './activate-webhook-button';
import { Card } from '@flowforge/ui';
import { Bot, Info } from 'lucide-react';

/**
 * Página de configuração do Telegram Bot
 * Permite configurar token, ativar/desativar webhook e visualizar status
 */
export default function TelegramIntegrationPage() {
  const { t } = useI18n();
  const [isTokenSaved, setIsTokenSaved] = useState(false);

  // Query para buscar configuração atual
  const { data: config, isLoading, refetch } = trpc.telegram.getConfig.useQuery(
    undefined,
    {
      refetchOnWindowFocus: false,
    },
  );

  // Mutation para salvar token
  const saveConfigMutation = trpc.telegram.saveConfig.useMutation({
    onSuccess: () => {
      setIsTokenSaved(true);
      refetch();
    },
  });

  // Mutation para ativar webhook
  const activateWebhookMutation = trpc.telegram.activateWebhook.useMutation({
    onSuccess: () => {
      refetch();
    },
  });

  // Mutation para desativar webhook
  const deactivateWebhookMutation = trpc.telegram.deactivateWebhook.useMutation({
    onSuccess: () => {
      refetch();
    },
  });

  const handleSaveToken = async (botToken: string) => {
    await saveConfigMutation.mutateAsync({ botToken });
  };

  const handleActivateWebhook = async () => {
    await activateWebhookMutation.mutateAsync();
  };

  const handleDeactivateWebhook = async () => {
    await deactivateWebhookMutation.mutateAsync();
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <div className="text-center">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-brand-primary mx-auto mb-4"></div>
          <p className="text-brand-muted">{t('common.loading')}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="p-4 space-y-6 max-w-4xl">
      {/* Header */}
      <div className="flex items-start gap-4">
        <div className="p-3 bg-brand-primary/10 rounded-lg">
          <Bot className="h-8 w-8 text-brand-primary" />
        </div>
        <div className="flex-1">
          <h1 className="text-2xl font-bold text-brand-foreground">
            {t('telegram.title')}
          </h1>
          <p className="text-brand-muted mt-1">
            {t('telegram.subtitle')}
          </p>
        </div>
      </div>

      {/* Informações de ajuda */}
      <Card className="p-4 bg-blue-50 dark:bg-blue-950/20 border-blue-200 dark:border-blue-800">
        <div className="flex gap-3">
          <Info className="h-5 w-5 text-blue-600 dark:text-blue-400 flex-shrink-0 mt-0.5" />
          <div className="space-y-2 text-sm">
            <p className="font-medium text-blue-900 dark:text-blue-100">
              {t('telegram.help.howToGetToken')}
            </p>
            <ol className="space-y-1 text-blue-800 dark:text-blue-200 list-decimal list-inside">
              <li>{t('telegram.help.step1')}</li>
              <li>{t('telegram.help.step2')}</li>
              <li>{t('telegram.help.step3')}</li>
              <li>{t('telegram.help.step4')}</li>
            </ol>
          </div>
        </div>
      </Card>

      {/* Formulário de Token */}
      <BotTokenForm
        currentToken={config?.botToken}
        onSave={handleSaveToken}
        isSaving={saveConfigMutation.isPending}
        error={saveConfigMutation.error?.message}
        success={isTokenSaved}
      />

      {/* Status do Webhook */}
      {config && (
        <>
          <WebhookStatusCard
            webhookUrl={config.webhookUrl}
            active={config.active}
            createdAt={config.createdAt}
            updatedAt={config.updatedAt}
          />

          {/* Botão de Ativar/Desativar Webhook */}
          <ActivateWebhookButton
            active={config.active}
            hasToken={!!config.botToken}
            onActivate={handleActivateWebhook}
            onDeactivate={handleDeactivateWebhook}
            isActivating={activateWebhookMutation.isPending}
            isDeactivating={deactivateWebhookMutation.isPending}
            activateError={activateWebhookMutation.error?.message}
            deactivateError={deactivateWebhookMutation.error?.message}
          />
        </>
      )}

      {/* Informação sobre webhook */}
      {config?.active && (
        <Card className="p-4 bg-green-50 dark:bg-green-950/20 border-green-200 dark:border-green-800">
          <div className="flex gap-3">
            <Info className="h-5 w-5 text-green-600 dark:text-green-400 flex-shrink-0 mt-0.5" />
            <div className="text-sm">
              <p className="font-medium text-green-900 dark:text-green-100">
                {t('telegram.status.webhookActive')}
              </p>
              <p className="text-green-800 dark:text-green-200 mt-1">
                {t('telegram.help.webhookInfo')}
              </p>
            </div>
          </div>
        </Card>
      )}
    </div>
  );
}
