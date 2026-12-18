'use client';

import { useState, useEffect } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { Card, CardContent, CardHeader, CardTitle, Button } from '@flowforge/ui';
import { ProtectedRoute } from '@/components/auth/protected-route';
import { trpc } from '@/lib/trpc';
import { useI18n } from '@/providers/i18n-provider';
import { ArrowLeft, Loader2 } from 'lucide-react';
import Link from 'next/link';

export default function EditAlertPage() {
  const router = useRouter();
  const params = useParams();
  const { t } = useI18n();
  const alertId = params.alertId as string;
  const [isSubmitting, setIsSubmitting] = useState(false);

  const { data: alert, isLoading } = trpc.workflows.getAlert.useQuery({ alertId });
  const { data: workflows } = trpc.workflows.list.useQuery({});

  const [formData, setFormData] = useState({
    workflowId: '',
    name: '',
    description: '',
    type: 'ERROR_RATE' as const,
    severity: 'WARNING' as const,
    threshold: 80,
    timeWindow: 60,
    channels: ['EMAIL'] as Array<'EMAIL' | 'SLACK' | 'WEBHOOK'>,
    emailTo: [] as string[],
    slackWebhook: '',
    webhookUrl: '',
  });

  useEffect(() => {
    if (alert) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- intentional state sync from external data source
      setFormData({
        workflowId: alert.workflowId,
        name: alert.name,
        description: alert.description || '',
        type: alert.type as any,
        severity: alert.severity as any,
        threshold: alert.threshold,
        timeWindow: alert.timeWindow,
        channels: alert.channels,
        emailTo: alert.emailTo || [],
        slackWebhook: alert.slackWebhook || '',
        webhookUrl: alert.webhookUrl || '',
      });
    }
  }, [alert]);

  const updateAlertMutation = trpc.workflows.updateAlert.useMutation({
    onSuccess: () => {
      router.push('/workflows/alerts');
    },
    onError: (error) => {
      window.alert(`${t('legacy.workflows.alertForm.errorPrefix')}: ${error.message}`);
      setIsSubmitting(false);
    },
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);

    try {
      await updateAlertMutation.mutateAsync({
        alertId,
        ...formData,
        emailTo: formData.emailTo.filter(e => e.trim()),
        slackWebhook: formData.slackWebhook || undefined,
        webhookUrl: formData.webhookUrl || undefined,
      });
    } catch (error) {
      console.error(t('legacy.workflows.alertForm.updateErrorLog'), error);
      setIsSubmitting(false);
    }
  };

  if (isLoading) {
    return (
      <ProtectedRoute>
        <div className="flex items-center justify-center h-96">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
        </div>
      </ProtectedRoute>
    );
  }

  return (
    <ProtectedRoute>
      <div className="space-y-6">
        <div className="flex items-center gap-4">
          <Link href="/workflows/alerts">
            <Button variant="ghost" size="sm">
              <ArrowLeft className="h-4 w-4 mr-2" />
              {t('legacy.workflows.alertForm.back')}
            </Button>
          </Link>
          <div>
            <h1 className="text-3xl font-bold">{t('legacy.workflows.alertForm.editTitle')}</h1>
            <p className="text-muted-foreground">{t('legacy.workflows.alertForm.editDescription')}</p>
          </div>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>{t('legacy.workflows.alertForm.configuration')}</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-6">
              {/* Workflow Selection */}
              <div>
                <label className="block text-sm font-medium mb-2 text-brand-foreground">{t('legacy.workflows.alertForm.workflow')}</label>
                <select
                  value={formData.workflowId}
                  onChange={(e) => setFormData({ ...formData, workflowId: e.target.value })}
                  className="w-full px-3 py-2 border border-brand-border rounded-[3px] bg-brand-surface text-brand-foreground text-sm focus:outline-none focus:ring-1 focus:ring-brand-primary"
                  required
                >
                  <option value="">{t('legacy.workflows.alertForm.selectWorkflow')}</option>
                  {workflows?.workflows.map((wf) => (
                    <option key={wf.id} value={wf.id}>
                      {wf.name}
                    </option>
                  ))}
                </select>
              </div>

              {/* Alert Name */}
              <div>
                <label className="block text-sm font-medium mb-2 text-brand-foreground">{t('legacy.workflows.alertForm.alertName')}</label>
                <input
                  type="text"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  className="w-full px-3 py-2 border border-brand-border rounded-[3px] bg-brand-surface text-brand-foreground text-sm placeholder:text-brand-muted focus:outline-none focus:ring-1 focus:ring-brand-primary"
                  required
                />
              </div>

              {/* Description */}
              <div>
                <label className="block text-sm font-medium mb-2 text-brand-foreground">{t('legacy.workflows.alertForm.description')}</label>
                <textarea
                  value={formData.description}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  className="w-full px-3 py-2 border border-brand-border rounded-[3px] bg-brand-surface text-brand-foreground text-sm placeholder:text-brand-muted focus:outline-none focus:ring-1 focus:ring-brand-primary"
                  rows={3}
                />
              </div>

              {/* Alert Type */}
              <div>
                <label className="block text-sm font-medium mb-2 text-brand-foreground">{t('legacy.workflows.alertForm.alertType')}</label>
                <select
                  value={formData.type}
                  onChange={(e) => setFormData({ ...formData, type: e.target.value as any })}
                  className="w-full px-3 py-2 border border-brand-border rounded-[3px] bg-brand-surface text-brand-foreground text-sm focus:outline-none focus:ring-1 focus:ring-brand-primary"
                  required
                >
                  <option value="ERROR_RATE">{t('legacy.workflows.alerts.types.ERROR_RATE')}</option>
                  <option value="SUCCESS_RATE">{t('legacy.workflows.alerts.types.SUCCESS_RATE')}</option>
                  <option value="EXECUTION_DURATION">{t('legacy.workflows.alerts.types.EXECUTION_DURATION')}</option>
                  <option value="FAILED_EXECUTIONS">{t('legacy.workflows.alerts.types.EXECUTION_FAILED')}</option>
                  <option value="EXECUTION_COUNT">{t('legacy.workflows.alerts.types.EXECUTION_COUNT')}</option>
                </select>
              </div>

              {/* Severity */}
              <div>
                <label className="block text-sm font-medium mb-2 text-brand-foreground">{t('legacy.workflows.alertForm.severity')}</label>
                <select
                  value={formData.severity}
                  onChange={(e) => setFormData({ ...formData, severity: e.target.value as any })}
                  className="w-full px-3 py-2 border border-brand-border rounded-[3px] bg-brand-surface text-brand-foreground text-sm focus:outline-none focus:ring-1 focus:ring-brand-primary"
                  required
                >
                  <option value="INFO">{t('legacy.workflows.alerts.severity.INFO')}</option>
                  <option value="WARNING">{t('legacy.workflows.alerts.severity.WARNING')}</option>
                  <option value="CRITICAL">{t('legacy.workflows.alerts.severity.CRITICAL')}</option>
                </select>
              </div>

              {/* Threshold */}
              <div>
                <label className="block text-sm font-medium mb-2 text-brand-foreground">{t('legacy.workflows.alertForm.threshold')}</label>
                <input
                  type="number"
                  value={formData.threshold}
                  onChange={(e) => setFormData({ ...formData, threshold: Number(e.target.value) })}
                  className="w-full px-3 py-2 border border-brand-border rounded-[3px] bg-brand-surface text-brand-foreground text-sm focus:outline-none focus:ring-1 focus:ring-brand-primary"
                  required
                />
              </div>

              {/* Time Window */}
              <div>
                <label className="block text-sm font-medium mb-2 text-brand-foreground">{t('legacy.workflows.alertForm.timeWindow')}</label>
                <input
                  type="number"
                  value={formData.timeWindow}
                  onChange={(e) => setFormData({ ...formData, timeWindow: Number(e.target.value) })}
                  className="w-full px-3 py-2 border border-brand-border rounded-[3px] bg-brand-surface text-brand-foreground text-sm focus:outline-none focus:ring-1 focus:ring-brand-primary"
                  required
                />
              </div>

              {/* Notification Channels */}
              <div>
                <label className="block text-sm font-medium mb-2 text-brand-foreground">{t('legacy.workflows.alertForm.channels')}</label>
                <div className="space-y-2">
                  {(['EMAIL', 'SLACK', 'WEBHOOK'] as const).map((channel) => (
                    <label key={channel} className="flex items-center gap-2 text-brand-foreground">
                      <input
                        type="checkbox"
                        className="rounded-[2px] border-brand-border text-brand-primary focus:ring-brand-primary"
                        checked={formData.channels.includes(channel)}
                        onChange={(e) => {
                          if (e.target.checked) {
                            setFormData({ ...formData, channels: [...formData.channels, channel] });
                          } else {
                            setFormData({
                              ...formData,
                              channels: formData.channels.filter((c) => c !== channel),
                            });
                          }
                        }}
                      />
                      {channel}
                    </label>
                  ))}
                </div>
              </div>

              {/* Email Recipients */}
              {formData.channels.includes('EMAIL') && (
                <div>
                  <label className="block text-sm font-medium mb-2 text-brand-foreground">{t('legacy.workflows.alertForm.emailRecipients')}</label>
                  <input
                    type="text"
                    value={formData.emailTo.join(', ')}
                    onChange={(e) =>
                      setFormData({ ...formData, emailTo: e.target.value.split(',').map((s) => s.trim()) })
                    }
                    className="w-full px-3 py-2 border border-brand-border rounded-[3px] bg-brand-surface text-brand-foreground text-sm placeholder:text-brand-muted focus:outline-none focus:ring-1 focus:ring-brand-primary"
                    placeholder={t('legacy.workflows.alertForm.emailPlaceholder')}
                  />
                </div>
              )}

              {/* Slack Webhook */}
              {formData.channels.includes('SLACK') && (
                <div>
                  <label className="block text-sm font-medium mb-2 text-brand-foreground">{t('legacy.workflows.alertForm.slackWebhook')}</label>
                  <input
                    type="url"
                    value={formData.slackWebhook}
                    onChange={(e) => setFormData({ ...formData, slackWebhook: e.target.value })}
                    className="w-full px-3 py-2 border border-brand-border rounded-[3px] bg-brand-surface text-brand-foreground text-sm placeholder:text-brand-muted focus:outline-none focus:ring-1 focus:ring-brand-primary"
                    placeholder={t('legacy.workflows.alertForm.slackPlaceholder')}
                  />
                </div>
              )}

              {/* Webhook URL */}
              {formData.channels.includes('WEBHOOK') && (
                <div>
                  <label className="block text-sm font-medium mb-2 text-brand-foreground">{t('legacy.workflows.alertForm.webhookUrl')}</label>
                  <input
                    type="url"
                    value={formData.webhookUrl}
                    onChange={(e) => setFormData({ ...formData, webhookUrl: e.target.value })}
                    className="w-full px-3 py-2 border border-brand-border rounded-[3px] bg-brand-surface text-brand-foreground text-sm placeholder:text-brand-muted focus:outline-none focus:ring-1 focus:ring-brand-primary"
                    placeholder={t('legacy.workflows.alertForm.webhookPlaceholder')}
                  />
                </div>
              )}

              {/* Submit Button */}
              <div className="flex gap-3">
                <Button type="submit" disabled={isSubmitting}>
                  {isSubmitting ? (
                    <>
                      <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                      {t('legacy.workflows.alertForm.updating')}
                    </>
                  ) : (
                    t('legacy.workflows.alertForm.update')
                  )}
                </Button>
                <Link href="/workflows/alerts">
                  <Button type="button" variant="outline">
                    {t('common.actions.cancel')}
                  </Button>
                </Link>
              </div>
            </form>
          </CardContent>
        </Card>
      </div>
    </ProtectedRoute>
  );
}
