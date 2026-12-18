'use client';

import { Card, CardContent, Button, Badge } from '@flowforge/ui';
import { ProtectedRoute } from '@/components/auth/protected-route';
import { trpc } from '@/lib/trpc';
import { useI18n } from '@/providers/i18n-provider';
import { Bell, Plus, Trash2, Edit, AlertCircle, CheckCircle2, Info } from 'lucide-react';
import Link from 'next/link';

type AlertType = 'ERROR_RATE' | 'SUCCESS_RATE' | 'EXECUTION_DURATION' | 'EXECUTION_FAILED' | 'EXECUTION_COUNT';
type AlertSeverity = 'INFO' | 'WARNING' | 'CRITICAL';

const severityConfig: Record<AlertSeverity, { color: string; icon: any }> = {
  INFO: { color: 'bg-blue-100 text-blue-800', icon: Info },
  WARNING: { color: 'bg-yellow-100 text-yellow-800', icon: AlertCircle },
  CRITICAL: { color: 'bg-red-100 text-red-800', icon: AlertCircle },
};

export default function WorkflowAlertsPage() {
  const { t, locale } = useI18n();

  const { data: alerts, isLoading, refetch } = trpc.workflows.listAlerts.useQuery({});

  const deleteAlertMutation = trpc.workflows.deleteAlert.useMutation({
    onSuccess: () => {
      refetch();
    },
  });

  const handleDelete = async (alertId: string) => {
    if (confirm(t('legacy.workflows.alerts.confirmDelete'))) {
      await deleteAlertMutation.mutateAsync({ alertId });
    }
  };

  const typeLabels: Record<AlertType, string> = {
    ERROR_RATE: t('legacy.workflows.alerts.types.ERROR_RATE'),
    SUCCESS_RATE: t('legacy.workflows.alerts.types.SUCCESS_RATE'),
    EXECUTION_DURATION: t('legacy.workflows.alerts.types.EXECUTION_DURATION'),
    EXECUTION_FAILED: t('legacy.workflows.alerts.types.EXECUTION_FAILED'),
    EXECUTION_COUNT: t('legacy.workflows.alerts.types.EXECUTION_COUNT'),
  };

  const severityLabels: Record<AlertSeverity, string> = {
    INFO: t('legacy.workflows.alerts.severity.INFO'),
    WARNING: t('legacy.workflows.alerts.severity.WARNING'),
    CRITICAL: t('legacy.workflows.alerts.severity.CRITICAL'),
  };

  const formatDate = (date: Date | string) => {
    return new Date(date).toLocaleDateString(locale === 'pt' ? 'pt-BR' : locale === 'es' ? 'es-ES' : 'en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  return (
    <ProtectedRoute>
      <div className="p-6 space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold tracking-tight">{t('legacy.workflows.alerts.title')}</h1>
            <p className="text-sm text-brand-muted mt-1">
              {t('legacy.workflows.alerts.description')}
            </p>
          </div>
          <Link href="/workflows/alerts/new">
            <Button className="flex items-center gap-2">
              <Plus className="h-4 w-4" />
              {t('legacy.workflows.alerts.create')}
            </Button>
          </Link>
        </div>

        {/* Alerts List */}
        {isLoading ? (
          <Card>
            <CardContent className="p-8 text-center">
              <p className="text-brand-muted">{t('legacy.workflows.alerts.loading')}</p>
            </CardContent>
          </Card>
        ) : !alerts || alerts.length === 0 ? (
          <Card>
            <CardContent className="p-8 text-center">
              <Bell className="h-12 w-12 mx-auto mb-4 text-brand-muted" />
              <p className="text-brand-muted mb-4">{t('legacy.workflows.alerts.empty')}</p>
              <Link href="/workflows/alerts/new">
                <Button>{t('legacy.workflows.alerts.createFirst')}</Button>
              </Link>
            </CardContent>
          </Card>
        ) : (
          <div className="grid grid-cols-1 gap-4">
            {alerts.map((alert: any) => {
              const SeverityIcon = severityConfig[alert.severity as AlertSeverity].icon;
              
              return (
                <Card key={alert.id} className="hover:shadow-md transition-shadow">
                  <CardContent className="p-6">
                    <div className="flex items-start justify-between">
                      <div className="flex-1 space-y-3">
                        {/* Alert Header */}
                        <div className="flex items-center gap-3">
                          <Bell className="h-5 w-5 text-brand-muted" />
                          <h3 className="text-lg font-semibold">{alert.name}</h3>
                          <Badge className={severityConfig[alert.severity as AlertSeverity].color}>
                            <SeverityIcon className="h-3 w-3 mr-1" />
                            {severityLabels[alert.severity as AlertSeverity]}
                          </Badge>
                          <Badge variant={alert.enabled ? 'default' : 'outline'}>
                            {alert.enabled ? (
                              <>
                                <CheckCircle2 className="h-3 w-3 mr-1" />
                                {t('legacy.workflows.alerts.enabled')}
                              </>
                            ) : (
                              t('legacy.workflows.alerts.disabled')
                            )}
                          </Badge>
                        </div>

                        {alert.description && (
                          <p className="text-sm text-brand-muted">{alert.description}</p>
                        )}

                        {/* Alert Details */}
                        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
                          <div>
                            <p className="text-xs text-brand-muted mb-1">{t('legacy.workflows.alerts.workflow')}</p>
                            <p className="font-medium">{alert.workflow.name}</p>
                          </div>

                          <div>
                            <p className="text-xs text-brand-muted mb-1">{t('legacy.workflows.alerts.type')}</p>
                            <p className="font-medium">{typeLabels[alert.type as AlertType]}</p>
                          </div>

                          <div>
                            <p className="text-xs text-brand-muted mb-1">{t('legacy.workflows.alerts.threshold')}</p>
                            <p className="font-medium">
                              {alert.type === 'EXECUTION_DURATION'
                                ? `${alert.threshold}ms`
                                : alert.type.includes('RATE')
                                ? `${alert.threshold}%`
                                : alert.threshold}
                            </p>
                          </div>

                          <div>
                            <p className="text-xs text-brand-muted mb-1">{t('legacy.workflows.alerts.timeWindow')}</p>
                            <p className="font-medium">
                              {t('legacy.workflows.alerts.timeWindowValue', { minutes: alert.timeWindow })}
                            </p>
                          </div>
                        </div>

                        {/* Notification Channels */}
                        <div className="flex items-center gap-2">
                          <p className="text-xs text-brand-muted">{t('legacy.workflows.alerts.channels')}</p>
                          {alert.channels.map((channel: string) => (
                            <Badge key={channel} variant="outline" className="text-xs">
                              {channel}
                            </Badge>
                          ))}
                        </div>

                        {/* Alert Stats */}
                        {alert.lastTriggered && (
                          <div className="flex items-center gap-4 text-xs text-brand-muted pt-2 border-t">
                            <span>
                              {t('legacy.workflows.alerts.lastTriggered', {
                                date: formatDate(alert.lastTriggered),
                              })}
                            </span>
                            <span>
                              {alert.triggerCount === 1
                                ? t('legacy.workflows.alerts.triggeredOne', { count: alert.triggerCount })
                                : t('legacy.workflows.alerts.triggeredMany', { count: alert.triggerCount })}
                            </span>
                          </div>
                        )}
                      </div>

                      {/* Actions */}
                      <div className="flex gap-2 ml-4">
                        <Link href={`/workflows/alerts/${alert.id}/edit`}>
                          <Button variant="outline" size="sm">
                            <Edit className="h-4 w-4" />
                          </Button>
                        </Link>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => handleDelete(alert.id)}
                          className="text-red-600 hover:text-red-700"
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}
      </div>
    </ProtectedRoute>
  );
}
