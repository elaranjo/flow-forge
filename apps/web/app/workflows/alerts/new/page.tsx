'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Card, CardContent, CardHeader, CardTitle, Button } from '@flowforge/ui';
import { ProtectedRoute } from '@/components/auth/protected-route';
import { trpc } from '@/lib/trpc';
import { useI18n } from '@/providers/i18n-provider';
import { ArrowLeft, Loader2 } from 'lucide-react';
import Link from 'next/link';

export default function NewAlertPage() {
  const router = useRouter();
  const { t } = useI18n();
  const [isSubmitting, setIsSubmitting] = useState(false);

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

  const createAlertMutation = trpc.workflows.createAlert.useMutation({
    onSuccess: () => {
      router.push('/workflows/alerts');
    },
    onError: (error) => {
      alert(`${t('legacy.workflows.alertForm.errorPrefix')}: ${error.message}`);
      setIsSubmitting(false);
    },
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);

    try {
      await createAlertMutation.mutateAsync({
        ...formData,
        emailTo: formData.emailTo.filter((e) => e.trim()),
        slackWebhook: formData.slackWebhook || undefined,
        webhookUrl: formData.webhookUrl || undefined,
      });
    } catch (error) {
      console.error(t('legacy.workflows.alertForm.createErrorLog'), error);
    }
  };

  const handleChannelToggle = (channel: 'EMAIL' | 'SLACK' | 'WEBHOOK') => {
    setFormData(prev => ({
      ...prev,
      channels: prev.channels.includes(channel)
        ? prev.channels.filter(c => c !== channel)
        : [...prev.channels, channel],
    }));
  };

  return (
    <ProtectedRoute>
      <div className="p-6 space-y-6">
        <div className="flex items-center gap-4">
          <Link href="/workflows/alerts">
            <Button variant="outline" size="sm">
              <ArrowLeft className="h-4 w-4 mr-2" />
              {t('legacy.workflows.alertForm.back')}
            </Button>
          </Link>
          <h1 className="text-3xl font-bold tracking-tight">
            {t('legacy.workflows.alertForm.createTitle')}
          </h1>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>{t('legacy.workflows.alertForm.configuration')}</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-6">
              {/* Workflow Selection */}
              <div className="space-y-2">
                <label className="text-sm font-medium text-brand-foreground">
                  {t('legacy.workflows.alertForm.workflow')} <span className="text-brand-danger">*</span>
                </label>
                <select
                  required
                  className="w-full px-3 py-2 border border-brand-border rounded-[3px] bg-brand-surface text-brand-foreground text-sm focus:outline-none focus:ring-1 focus:ring-brand-primary"
                  value={formData.workflowId}
                  onChange={(e) => setFormData(prev => ({ ...prev, workflowId: e.target.value }))}
                >
                  <option value="">{t('legacy.workflows.alertForm.selectWorkflow')}</option>
                  {workflows?.workflows?.map((wf: any) => (
                    <option key={wf.id} value={wf.id}>
                      {wf.name}
                    </option>
                  ))}
                </select>
              </div>

              {/* Alert Name */}
              <div className="space-y-2">
                <label className="text-sm font-medium text-brand-foreground">
                  {t('legacy.workflows.alertForm.alertName')} <span className="text-brand-danger">*</span>
                </label>
                <input
                  type="text"
                  required
                  className="w-full px-3 py-2 border border-brand-border rounded-[3px] bg-brand-surface text-brand-foreground text-sm placeholder:text-brand-muted focus:outline-none focus:ring-1 focus:ring-brand-primary"
                  value={formData.name}
                  onChange={(e) => setFormData(prev => ({ ...prev, name: e.target.value }))}
                  placeholder={t('legacy.workflows.alertForm.alertNamePlaceholder')}
                />
              </div>

              {/* Description */}
              <div className="space-y-2">
                <label className="text-sm font-medium text-brand-foreground">{t('legacy.workflows.alertForm.description')}</label>
                <textarea
                  rows={3}
                  className="w-full px-3 py-2 border border-brand-border rounded-[3px] bg-brand-surface text-brand-foreground text-sm placeholder:text-brand-muted focus:outline-none focus:ring-1 focus:ring-brand-primary"
                  value={formData.description}
                  onChange={(e) => setFormData(prev => ({ ...prev, description: e.target.value }))}
                  placeholder={t('legacy.workflows.alertForm.descriptionPlaceholder')}
                />
              </div>

              {/* Alert Type */}
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <label className="text-sm font-medium text-brand-foreground">
                    {t('legacy.workflows.alertForm.alertType')} <span className="text-brand-danger">*</span>
                  </label>
                  <select
                    required
                    className="w-full px-3 py-2 border border-brand-border rounded-[3px] bg-brand-surface text-brand-foreground text-sm focus:outline-none focus:ring-1 focus:ring-brand-primary"
                    value={formData.type}
                    onChange={(e) => setFormData(prev => ({ ...prev, type: e.target.value as any }))}
                  >
                    <option value="ERROR_RATE">{t('legacy.workflows.alerts.types.ERROR_RATE')}</option>
                    <option value="SUCCESS_RATE">{t('legacy.workflows.alerts.types.SUCCESS_RATE')}</option>
                    <option value="EXECUTION_DURATION">{t('legacy.workflows.alerts.types.EXECUTION_DURATION')}</option>
                    <option value="EXECUTION_FAILED">{t('legacy.workflows.alerts.types.EXECUTION_FAILED')}</option>
                    <option value="EXECUTION_COUNT">{t('legacy.workflows.alerts.types.EXECUTION_COUNT')}</option>
                  </select>
                </div>

                <div className="space-y-2">
                  <label className="text-sm font-medium text-brand-foreground">
                    {t('legacy.workflows.alertForm.severity')} <span className="text-brand-danger">*</span>
                  </label>
                  <select
                    required
                    className="w-full px-3 py-2 border border-brand-border rounded-[3px] bg-brand-surface text-brand-foreground text-sm focus:outline-none focus:ring-1 focus:ring-brand-primary"
                    value={formData.severity}
                    onChange={(e) => setFormData(prev => ({ ...prev, severity: e.target.value as any }))}
                  >
                    <option value="INFO">{t('legacy.workflows.alerts.severity.INFO')}</option>
                    <option value="WARNING">{t('legacy.workflows.alerts.severity.WARNING')}</option>
                    <option value="CRITICAL">{t('legacy.workflows.alerts.severity.CRITICAL')}</option>
                  </select>
                </div>
              </div>

              {/* Threshold & Time Window */}
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <label className="text-sm font-medium text-brand-foreground">
                    {t('legacy.workflows.alertForm.threshold')} <span className="text-brand-danger">*</span>
                  </label>
                  <input
                    type="number"
                    required
                    className="w-full px-3 py-2 border border-brand-border rounded-[3px] bg-brand-surface text-brand-foreground text-sm focus:outline-none focus:ring-1 focus:ring-brand-primary"
                    value={formData.threshold}
                    onChange={(e) => setFormData(prev => ({ ...prev, threshold: Number(e.target.value) }))}
                    placeholder={
                      formData.type.includes('RATE')
                        ? t('legacy.workflows.alertForm.thresholdPlaceholderRate')
                        : t('legacy.workflows.alertForm.thresholdPlaceholderValue')
                    }
                  />
                  <p className="text-xs text-brand-muted">
                    {((formData.type as string) === 'EXECUTION_DURATION') &&
                      t('legacy.workflows.alertForm.thresholdHintDuration')}
                    {(String(formData.type).includes('RATE')) &&
                      t('legacy.workflows.alertForm.thresholdHintRate')}
                    {((formData.type as string) === 'EXECUTION_COUNT') &&
                      t('legacy.workflows.alertForm.thresholdHintCount')}
                  </p>
                </div>

                <div className="space-y-2">
                  <label className="text-sm font-medium text-brand-foreground">
                    {t('legacy.workflows.alertForm.timeWindow')} <span className="text-brand-danger">*</span>
                  </label>
                  <input
                    type="number"
                    required
                    min="1"
                    className="w-full px-3 py-2 border border-brand-border rounded-[3px] bg-brand-surface text-brand-foreground text-sm focus:outline-none focus:ring-1 focus:ring-brand-primary"
                    value={formData.timeWindow}
                    onChange={(e) => setFormData(prev => ({ ...prev, timeWindow: Number(e.target.value) }))}
                  />
                </div>
              </div>

              {/* Notification Channels */}
              <div className="space-y-3">
                <label className="text-sm font-medium text-brand-foreground">{t('legacy.workflows.alertForm.channels')}</label>
                
                <div className="space-y-2">
                  <label className="flex items-center gap-2 text-brand-foreground">
                    <input
                      type="checkbox"
                      className="rounded-[2px] border-brand-border text-brand-primary focus:ring-brand-primary"
                      checked={formData.channels.includes('EMAIL')}
                      onChange={() => handleChannelToggle('EMAIL')}
                    />
                    <span className="text-sm">{t('legacy.workflows.alertForm.channelEmail')}</span>
                  </label>
                  
                  {formData.channels.includes('EMAIL') && (
                    <input
                      type="text"
                      className="w-full px-3 py-2 border border-brand-border rounded-[3px] bg-brand-surface text-brand-foreground text-sm placeholder:text-brand-muted focus:outline-none focus:ring-1 focus:ring-brand-primary"
                      placeholder={t('legacy.workflows.alertForm.emailPlaceholder')}
                      onChange={(e) => setFormData(prev => ({ 
                        ...prev, 
                        emailTo: e.target.value.split(',').map((s) => s.trim()) 
                      }))}
                    />
                  )}
                </div>

                <div className="space-y-2">
                  <label className="flex items-center gap-2 text-brand-foreground">
                    <input
                      type="checkbox"
                      className="rounded-[2px] border-brand-border text-brand-primary focus:ring-brand-primary"
                      checked={formData.channels.includes('SLACK')}
                      onChange={() => handleChannelToggle('SLACK')}
                    />
                    <span className="text-sm">{t('legacy.workflows.alertForm.channelSlack')}</span>
                  </label>
                  
                  {formData.channels.includes('SLACK') && (
                    <input
                      type="url"
                      className="w-full px-3 py-2 border border-brand-border rounded-[3px] bg-brand-surface text-brand-foreground text-sm placeholder:text-brand-muted focus:outline-none focus:ring-1 focus:ring-brand-primary"
                      placeholder={t('legacy.workflows.alertForm.slackPlaceholder')}
                      value={formData.slackWebhook}
                      onChange={(e) => setFormData(prev => ({ ...prev, slackWebhook: e.target.value }))}
                    />
                  )}
                </div>

                <div className="space-y-2">
                  <label className="flex items-center gap-2 text-brand-foreground">
                    <input
                      type="checkbox"
                      className="rounded-[2px] border-brand-border text-brand-primary focus:ring-brand-primary"
                      checked={formData.channels.includes('WEBHOOK')}
                      onChange={() => handleChannelToggle('WEBHOOK')}
                    />
                    <span className="text-sm">{t('legacy.workflows.alertForm.channelWebhook')}</span>
                  </label>
                  
                  {formData.channels.includes('WEBHOOK') && (
                    <input
                      type="url"
                      className="w-full px-3 py-2 border border-brand-border rounded-[3px] bg-brand-surface text-brand-foreground text-sm placeholder:text-brand-muted focus:outline-none focus:ring-1 focus:ring-brand-primary"
                      placeholder={t('legacy.workflows.alertForm.webhookPlaceholder')}
                      value={formData.webhookUrl}
                      onChange={(e) => setFormData(prev => ({ ...prev, webhookUrl: e.target.value }))}
                    />
                  )}
                </div>
              </div>

              {/* Submit */}
              <div className="flex gap-2 pt-4">
                <Button type="submit" disabled={isSubmitting}>
                  {isSubmitting ? (
                    <>
                      <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                      {t('legacy.workflows.alertForm.creating')}
                    </>
                  ) : (
                    t('legacy.workflows.alertForm.create')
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
