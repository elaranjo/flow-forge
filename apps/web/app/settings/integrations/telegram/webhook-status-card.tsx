'use client';

import { useI18n } from '@/providers/i18n-provider';
import { Card, Badge } from '@flowforge/ui';
import { Link2, CheckCircle, XCircle, Copy, Calendar } from 'lucide-react';
import { format } from 'date-fns';
import { pt, enUS } from 'date-fns/locale';
import { useState } from 'react';

interface WebhookStatusCardProps {
  webhookUrl: string | null;
  active: boolean;
  createdAt: Date;
  updatedAt: Date;
}

/**
 * Card que exibe o status do webhook do Telegram
 */
export function WebhookStatusCard({
  webhookUrl,
  active,
  createdAt,
  updatedAt,
}: WebhookStatusCardProps) {
  const { t, locale } = useI18n();
  const [copied, setCopied] = useState(false);

  const getDateLocale = () => (locale === 'pt' ? pt : enUS);

  const formatDate = (date: Date) => {
    return format(new Date(date), 'PPp', {
      locale: getDateLocale(),
    });
  };

  const handleCopyWebhookUrl = async () => {
    if (!webhookUrl) return;

    try {
      await navigator.clipboard.writeText(webhookUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (error) {
      console.error('Failed to copy webhook URL:', error);
    }
  };

  return (
    <Card className="p-6">
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold text-brand-foreground flex items-center gap-2">
            <Link2 className="h-5 w-5" />
            {t('telegram.webhook.title')}
          </h2>
          
          <Badge
            variant={active ? 'success' : 'secondary'}
            className="flex items-center gap-1"
          >
            {active ? (
              <>
                <CheckCircle className="h-3 w-3" />
                {t('telegram.status.active')}
              </>
            ) : (
              <>
                <XCircle className="h-3 w-3" />
                {t('telegram.status.inactive')}
              </>
            )}
          </Badge>
        </div>

        {/* Status de conexão */}
        <div className="space-y-3">
          <div>
            <p className="text-sm font-medium text-brand-foreground mb-1">
              {t('telegram.webhook.status')}
            </p>
            <p className="text-sm text-brand-muted">
              {active
                ? t('telegram.status.webhookActive')
                : t('telegram.status.webhookInactive')}
            </p>
          </div>

          {/* URL do Webhook */}
          {webhookUrl && (
            <div>
              <p className="text-sm font-medium text-brand-foreground mb-2">
                {t('telegram.webhook.url')}
              </p>
              <div className="flex items-center gap-2">
                <div className="flex-1 p-3 bg-brand-surface-muted rounded-lg border border-brand-border">
                  <code className="text-xs text-brand-foreground break-all font-mono">
                    {webhookUrl}
                  </code>
                </div>
                <button
                  onClick={handleCopyWebhookUrl}
                  className="p-2 hover:bg-brand-surface-muted rounded-lg transition-colors"
                  title={t('common.copy')}
                >
                  {copied ? (
                    <CheckCircle className="h-4 w-4 text-green-600" />
                  ) : (
                    <Copy className="h-4 w-4 text-brand-muted" />
                  )}
                </button>
              </div>
            </div>
          )}

          {/* Informações de data */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
            <div>
              <p className="text-xs font-medium text-brand-muted mb-1 flex items-center gap-1">
                <Calendar className="h-3 w-3" />
                {t('telegram.webhook.createdAt')}
              </p>
              <p className="text-sm text-brand-foreground">
                {formatDate(createdAt)}
              </p>
            </div>
            <div>
              <p className="text-xs font-medium text-brand-muted mb-1 flex items-center gap-1">
                <Calendar className="h-3 w-3" />
                {t('telegram.webhook.updatedAt')}
              </p>
              <p className="text-sm text-brand-foreground">
                {formatDate(updatedAt)}
              </p>
            </div>
          </div>
        </div>

        {/* Indicador visual de status */}
        <div className="pt-4 border-t border-brand-border">
          <div className="flex items-center gap-3">
            <div
              className={`h-3 w-3 rounded-full ${
                active
                  ? 'bg-green-500 animate-pulse'
                  : 'bg-gray-400 dark:bg-gray-600'
              }`}
            />
            <p className="text-sm text-brand-muted">
              {active
                ? t('telegram.status.receivingMessages')
                : t('telegram.status.notReceivingMessages')}
            </p>
          </div>
        </div>
      </div>
    </Card>
  );
}
