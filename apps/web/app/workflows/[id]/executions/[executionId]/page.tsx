'use client';

import { useMemo, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { ArrowLeft, RotateCw, XCircle } from 'lucide-react';
import { Button, Card, CardContent, CardHeader, CardTitle, useToast } from '@flowforge/ui';

import { ProtectedRoute } from '@/components/auth/protected-route';
import { trpc } from '@/lib/trpc';
import { ExecutionStatusBadge } from '@/components/workflows/execution-status-badge';
import { ExecutionTimeline } from '@/components/workflows/execution-timeline';
import { useI18n } from '@/providers/i18n-provider';

export default function ExecutionDetailsPage() {
  const params = useParams();
  const router = useRouter();
  const workflowId = params.id as string;
  const executionId = params.executionId as string;
  const { t, locale } = useI18n();
  const { toast } = useToast();
  const [isRetrying, setIsRetrying] = useState(false);
  const [isCancelling, setIsCancelling] = useState(false);

  const dateTimeFormatter = useMemo(
    () =>
      new Intl.DateTimeFormat(locale === 'pt' ? 'pt-BR' : locale === 'es' ? 'es-ES' : 'en-US', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      }),
    [locale],
  );

  const formatDate = (value: Date | string) => dateTimeFormatter.format(new Date(value));

  const { data: execution, isLoading, refetch } = trpc.workflows.getExecutionDetails.useQuery({
    workflowId,
    executionId,
  });

  // Epic 6: Observability - Timeline with metrics
  const { data: timeline } = trpc.workflows.getExecutionTimeline.useQuery(
    {
      workflowId,
      executionId,
    },
    {
      enabled: !!execution,
    }
  );

  const retryMutation = trpc.workflows.retryExecution.useMutation({
    onSuccess: (data) => {
      toast({
        title: t('workflows.executions.retry.success'),
        description: t('workflows.executions.retry.successDescription'),
      });
      router.push(`/workflows/${workflowId}/executions/${data.newExecutionId}`);
    },
    onError: (error) => {
      toast({
        title: t('workflows.executions.retry.error'),
        description: error.message,
        variant: 'error',
      });
      setIsRetrying(false);
    },
  });

  const cancelMutation = trpc.workflows.cancelExecution.useMutation({
    onSuccess: () => {
      toast({
        title: t('workflows.executions.cancel.success'),
        description: t('workflows.executions.cancel.successDescription'),
      });
      refetch();
      setIsCancelling(false);
    },
    onError: (error) => {
      toast({
        title: t('workflows.executions.cancel.error'),
        description: error.message,
        variant: 'error',
      });
      setIsCancelling(false);
    },
  });

  const handleRetry = () => {
    setIsRetrying(true);
    retryMutation.mutate({ executionId, workflowId });
  };

  const handleCancel = () => {
    setIsCancelling(true);
    cancelMutation.mutate({ executionId, workflowId });
  };

  const formatDuration = (start?: Date | string | null, end?: Date | string | null) => {
    if (!start || !end) return '-';
    const ms = new Date(end).getTime() - new Date(start).getTime();
    if (ms < 1000) return `${ms}ms`;
    if (ms < 60000) return `${(ms / 1000).toFixed(2)}s`;
    return `${(ms / 60000).toFixed(2)}min`;
  };

  return (
    <ProtectedRoute>
      <div className="p-4 space-y-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-4">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => router.push(`/workflows/${workflowId}/executions`)}
              className="gap-2"
            >
              <ArrowLeft className="h-4 w-4" />
              {t('workflows.view.back')}
            </Button>
            <div>
              <h1 className="text-2xl font-bold text-brand-foreground">
                {t('workflows.executions.details.title')}
              </h1>
              <p className="text-sm text-brand-muted">
                {t('workflows.executions.labels.id')} {executionId}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            {execution && <ExecutionStatusBadge status={execution.status as any} />}
            {execution && (execution.status === 'RUNNING' || execution.status === 'QUEUED' || execution.status === 'PENDING') && (
              <Button
                variant="destructive"
                size="sm"
                onClick={handleCancel}
                disabled={isCancelling}
                className="gap-2"
              >
                <XCircle className="h-4 w-4" />
                {isCancelling ? t('workflows.executions.cancel.cancelling') : t('workflows.executions.cancel.button')}
              </Button>
            )}
            {execution && (execution.status === 'FAILED' || execution.status === 'CANCELLED') && (
              <Button
                variant="outline"
                size="sm"
                onClick={handleRetry}
                disabled={isRetrying}
                className="gap-2"
              >
                <RotateCw className="h-4 w-4" />
                {isRetrying ? t('workflows.executions.retry.retrying') : t('workflows.executions.retry.button')}
              </Button>
            )}
          </div>
        </div>

        {isLoading ? (
          <div className="text-center py-8 text-brand-muted">
            {t('workflows.executions.details.loading')}
          </div>
        ) : !execution ? (
          <div className="text-center py-8 text-brand-muted">
            {t('workflows.executions.details.notFound')}
          </div>
        ) : (
          <>
            <Card className="border-brand-border">
              <CardHeader>
                <CardTitle>{t('workflows.executions.details.summary')}</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                  <div>
                    <p className="text-sm text-brand-muted mb-1">
                      {t('workflows.executions.labels.status')}
                    </p>
                    <ExecutionStatusBadge status={execution.status as any} />
                  </div>
                  <div>
                    <p className="text-sm text-brand-muted mb-1">
                      {t('workflows.executions.labels.startedAt')}
                    </p>
                    <p className="text-brand-foreground">
                      {execution.startedAt
                        ? formatDate(execution.startedAt)
                        : formatDate(execution.createdAt)}
                    </p>
                  </div>
                  {execution.completedAt && (
                    <div>
                      <p className="text-sm text-brand-muted mb-1">
                        {t('workflows.executions.labels.completedAt')}
                      </p>
                      <p className="text-brand-foreground">{formatDate(execution.completedAt)}</p>
                    </div>
                  )}
                  <div>
                    <p className="text-sm text-brand-muted mb-1">
                      {t('workflows.executions.labels.duration')}
                    </p>
                    <p className="text-brand-foreground">
                      {formatDuration(execution.startedAt, execution.completedAt)}
                    </p>
                  </div>
                  <div>
                    <p className="text-sm text-brand-muted mb-1">
                      {t('workflows.executions.labels.nodes')}
                    </p>
                    <p className="text-brand-foreground">{execution.logs?.length || 0}</p>
                  </div>
                </div>

                {execution.input && Object.keys(execution.input).length > 0 && (
                  <div className="mt-6">
                    <h3 className="text-sm font-medium text-brand-foreground mb-2">
                      {t('workflows.executions.details.input')}
                    </h3>
                    <pre className="text-xs bg-brand-surface-muted p-3 rounded border border-brand-border overflow-x-auto">
                      {JSON.stringify(execution.input, null, 2)}
                    </pre>
                  </div>
                )}

                {execution.output && Object.keys(execution.output).length > 0 && (
                  <div className="mt-6">
                    <h3 className="text-sm font-medium text-brand-foreground mb-2">
                      {t('workflows.executions.details.output')}
                    </h3>
                    <pre className="text-xs bg-brand-surface-muted p-3 rounded border border-brand-border overflow-x-auto">
                      {JSON.stringify(execution.output, null, 2)}
                    </pre>
                  </div>
                )}

                {execution.error && (
                  <div className="mt-6">
                    <h3 className="text-sm font-medium text-brand-danger mb-2">
                      {t('workflows.executions.details.error')}
                    </h3>
                    <pre className="text-xs bg-brand-danger/10 text-brand-danger p-3 rounded border border-brand-danger/20 overflow-x-auto">
                      {execution.error}
                    </pre>
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Epic 6: Observability Summary */}
            {timeline && timeline.summary && (
              <Card className="border-brand-border">
                <CardHeader>
                  <CardTitle>{t('legacy.workflows.executionMetrics.title')}</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                    <div className="text-center p-4 bg-green-50 rounded-lg">
                      <div className="text-3xl font-bold text-green-600">
                        {timeline.summary.completedNodes}
                      </div>
                      <div className="text-sm text-gray-600 mt-1">
                        {t('legacy.workflows.executionMetrics.completedNodes')}
                      </div>
                    </div>
                    <div className="text-center p-4 bg-red-50 rounded-lg">
                      <div className="text-3xl font-bold text-red-600">
                        {timeline.summary.failedNodes}
                      </div>
                      <div className="text-sm text-gray-600 mt-1">
                        {t('legacy.workflows.executionMetrics.failedNodes')}
                      </div>
                    </div>
                    <div className="text-center p-4 bg-blue-50 rounded-lg">
                      <div className="text-3xl font-bold text-blue-600">
                        {timeline.summary.successRate.toFixed(1)}%
                      </div>
                      <div className="text-sm text-gray-600 mt-1">
                        {t('legacy.workflows.executionMetrics.successRate')}
                      </div>
                    </div>
                    <div className="text-center p-4 bg-gray-50 rounded-lg">
                      <div className="text-3xl font-bold text-gray-700">
                        {timeline.summary.totalNodes}
                      </div>
                      <div className="text-sm text-gray-600 mt-1">
                        {t('legacy.workflows.executionMetrics.totalNodes')}
                      </div>
                    </div>
                  </div>
                  {/* Progress Bar */}
                  <div className="mt-4">
                    <div className="flex justify-between text-sm text-gray-600 mb-2">
                      <span>{t('legacy.workflows.executionMetrics.progress')}</span>
                      <span>{timeline.summary.successRate.toFixed(1)}%</span>
                    </div>
                    <div className="w-full bg-gray-200 rounded-full h-3">
                      <div
                        className="bg-green-600 h-3 rounded-full transition-all"
                        style={{ width: `${timeline.summary.successRate}%` }}
                      />
                    </div>
                  </div>
                </CardContent>
              </Card>
            )}

            <Card className="border-brand-border">
              <CardHeader>
                <CardTitle>{t('workflows.executions.details.timeline')}</CardTitle>
              </CardHeader>
              <CardContent>
                {execution.logs && execution.logs.length > 0 ? (
                  <ExecutionTimeline logs={execution.logs as any} />
                ) : (
                  <div className="text-center py-8 text-brand-muted">
                    {t('workflows.executions.details.timelineEmpty')}
                  </div>
                )}
              </CardContent>
            </Card>
          </>
        )}
      </div>
    </ProtectedRoute>
  );
}
