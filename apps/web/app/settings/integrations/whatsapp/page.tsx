'use client';

import { useState } from 'react';
import { useI18n } from '@/providers/i18n-provider';
import { trpc } from '@/lib/trpc';
import { ConfigForm } from './whatsapp-config-form';
import { WebhookStatusCard } from './webhook-status-card';
import { ActivateWebhookButton } from './activate-webhook-button';
import { Button, Card, Input, Label } from '@flowforge/ui';
import { MessageSquare, Info } from 'lucide-react';

export default function WhatsAppIntegrationPage() {
  const { t } = useI18n();
  const [isConfigSaved, setIsConfigSaved] = useState(false);
  const [testTo, setTestTo] = useState('');
  const [testText, setTestText] = useState('');
  const [testSuccess, setTestSuccess] = useState<string | null>(null);

  const { data: config, isLoading, refetch } = trpc.twilioWhatsapp.getConfig.useQuery(undefined, {
    refetchOnWindowFocus: false,
  });

  const saveConfigMutation = trpc.twilioWhatsapp.saveConfig.useMutation({
    onSuccess: () => {
      setIsConfigSaved(true);
      refetch();
    },
  });

  const activateWebhookMutation = trpc.twilioWhatsapp.activateWebhook.useMutation({
    onSuccess: () => {
      refetch();
    },
  });

  const deactivateWebhookMutation = trpc.twilioWhatsapp.deactivateWebhook.useMutation({
    onSuccess: () => {
      refetch();
    },
  });

  const sendTestMessageMutation = trpc.twilioWhatsapp.sendTestMessage.useMutation({
    onSuccess: (data) => {
      if (data.success) {
        setTestSuccess(data.message);
        setTimeout(() => setTestSuccess(null), 3000);
      }
    },
  });

  const handleSaveConfig = async (params: {
    accountSid: string;
    authToken: string;
    fromNumber: string;
  }) => {
    await saveConfigMutation.mutateAsync(params);
  };

  const handleActivateWebhook = async () => {
    await activateWebhookMutation.mutateAsync();
  };

  const handleDeactivateWebhook = async () => {
    await deactivateWebhookMutation.mutateAsync();
  };

  const handleSendTestMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    setTestSuccess(null);
    await sendTestMessageMutation.mutateAsync({ to: testTo.trim(), text: testText.trim() });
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
      <div className="flex items-start gap-4">
        <div className="p-3 bg-brand-primary/10 rounded-lg">
          <MessageSquare className="h-8 w-8 text-brand-primary" />
        </div>
        <div className="flex-1">
          <h1 className="text-2xl font-bold text-brand-foreground">{t('whatsapp.title')}</h1>
          <p className="text-brand-muted mt-1">{t('whatsapp.subtitle')}</p>
        </div>
      </div>

      <ConfigForm
        currentAccountSid={config?.accountSid}
        currentAuthToken={config?.authToken}
        currentFromNumber={config?.fromNumber}
        onSave={handleSaveConfig}
        isSaving={saveConfigMutation.isPending}
        error={saveConfigMutation.error?.message}
        success={isConfigSaved}
      />

      {config && (
        <>
          <WebhookStatusCard
            webhookUrl={config.webhookUrl}
            active={config.active}
            createdAt={config.createdAt}
            updatedAt={config.updatedAt}
          />

          <ActivateWebhookButton
            active={config.active}
            hasConfig={!!config.accountSid && !!config.authToken && !!config.fromNumber}
            onActivate={handleActivateWebhook}
            onDeactivate={handleDeactivateWebhook}
            isActivating={activateWebhookMutation.isPending}
            isDeactivating={deactivateWebhookMutation.isPending}
            activateError={activateWebhookMutation.error?.message}
            deactivateError={deactivateWebhookMutation.error?.message}
          />
        </>
      )}

      {config?.active && (
        <Card className="p-4 bg-green-50 dark:bg-green-950/20 border-green-200 dark:border-green-800">
          <div className="flex gap-3">
            <Info className="h-5 w-5 text-green-600 dark:text-green-400 flex-shrink-0 mt-0.5" />
            <div className="text-sm">
              <p className="font-medium text-green-900 dark:text-green-100">
                {t('whatsapp.status.webhookActive')}
              </p>
              <p className="text-green-800 dark:text-green-200 mt-1">{t('whatsapp.help.webhookInfo')}</p>
            </div>
          </div>
        </Card>
      )}

      {config && (
        <Card className="p-6">
          <div className="space-y-4">
            <div>
              <h2 className="text-lg font-semibold text-brand-foreground mb-2">{t('whatsapp.testMessage.title')}</h2>
              <p className="text-sm text-brand-muted">{t('whatsapp.testMessage.description')}</p>
            </div>

            <form onSubmit={handleSendTestMessage} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="waTestTo">{t('whatsapp.testMessage.toLabel')}</Label>
                <Input
                  id="waTestTo"
                  value={testTo}
                  onChange={(e) => setTestTo(e.target.value)}
                  placeholder={t('whatsapp.testMessage.toPlaceholder')}
                  autoComplete="off"
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="waTestText">{t('whatsapp.testMessage.textLabel')}</Label>
                <Input
                  id="waTestText"
                  value={testText}
                  onChange={(e) => setTestText(e.target.value)}
                  placeholder={t('whatsapp.testMessage.textPlaceholder')}
                  autoComplete="off"
                />
              </div>

              {testSuccess && (
                <div className="p-3 rounded-lg border bg-green-50 dark:bg-green-950/20 border-green-200 dark:border-green-800">
                  <p className="text-sm text-green-800 dark:text-green-200">{testSuccess}</p>
                </div>
              )}

              {sendTestMessageMutation.error?.message && (
                <div className="p-3 rounded-lg border bg-red-50 dark:bg-red-950/20 border-red-200 dark:border-red-800">
                  <p className="text-sm text-red-800 dark:text-red-200">{sendTestMessageMutation.error.message}</p>
                </div>
              )}

              <div className="flex justify-end">
                <Button
                  type="submit"
                  disabled={
                    sendTestMessageMutation.isPending ||
                    !testTo.trim() ||
                    !testText.trim() ||
                    !config.active
                  }
                  className="gap-2"
                >
                  {sendTestMessageMutation.isPending
                    ? t('whatsapp.testMessage.sending')
                    : t('whatsapp.testMessage.sendButton')}
                </Button>
              </div>
            </form>
          </div>
        </Card>
      )}
    </div>
  );
}
