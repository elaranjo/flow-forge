'use client';

import { useMemo, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft, Play, Clock, CheckCircle2, XCircle } from 'lucide-react';
import { Button, Card, CardContent, CardHeader, CardTitle } from '@flowforge/ui';

import { ProtectedRoute } from '@/components/auth/protected-route';
import { trpc } from '@/lib/trpc';
import { ExecutionStatusBadge } from '@/components/workflows/execution-status-badge';
import { ExecutionFilters, type ExecutionFiltersState } from '@/components/workflows/execution-filters';
import { useI18n } from '@/providers/i18n-provider';

export default function WorkflowExecutionsPage() {
  const params = useParams();
  const router = useRouter();
  const workflowId = params.id as string;
  const { t, locale } = useI18n();
  const [page, setPage] = useState(1);
  const [filters, setFilters] = useState<ExecutionFiltersState>({});
  const limit = 20;

  const dateTimeFormatter = useMemo(
    () =>
      new Intl.DateTimeFormat(locale === 'pt' ? 'pt-BR' : 'en-US', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      }),
    [locale],
  );

  const formatDate = (value: Date | string) => dateTimeFormatter.format(new Date(value));

  const { data: workflow, isLoading: workflowLoading } = trpc.workflows.get.useQuery({
    id: workflowId,
  });

  const { data: executionsData, isLoading: executionsLoading, refetch } =
    trpc.workflows.getExecutionHistory.useQuery({
      workflowId,
      page,
      limit,
      status: filters.status,
      startDate: filters.startDate ? new Date(filters.startDate) : undefined,
      endDate: filters.endDate ? new Date(filters.endDate) : undefined,
    });

  const stats = useMemo(() => {
    if (!executionsData?.executions) {
      return { total: 0, queued: 0, completed: 0, failed: 0, running: 0 };
    }

    return executionsData.executions.reduce(
      (acc, exec) => {
        acc.total += 1;
        if (exec.status === 'QUEUED') acc.queued += 1;
        if (exec.status === 'COMPLETED') acc.completed += 1;
        if (exec.status === 'FAILED') acc.failed += 1;
        if (exec.status === 'RUNNING') acc.running += 1;
        return acc;
      },
      { total: 0, queued: 0, completed: 0, failed: 0, running: 0 },
    );
  }, [executionsData]);

  const formatDuration = (start?: Date | string | null, end?: Date | string | null) => {
    if (!start || !end) return '-';
    const ms = new Date(end).getTime() - new Date(start).getTime();
    if (ms < 1000) return `${ms}ms`;
    return `${(ms / 1000).toFixed(2)}s`;
  };

  return (
    <ProtectedRoute requiredPermissions={['workflows:read']}>
      <div className="p-4 space-y-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-4">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => router.push('/workflows/list')}
              className="gap-2"
            >
              <ArrowLeft className="h-4 w-4" />
              {t('workflows.view.back')}
            </Button>
            <div>
              <h1 className="text-2xl font-bold text-brand-foreground">
                {workflowLoading ? t('common.loading') : workflow?.name}
              </h1>
              <p className="text-sm text-brand-muted">{t('workflows.executions.title')}</p>
            </div>
          </div>
        </div>

        <ExecutionFilters
          onFilterChange={setFilters}
          showWorkflowFilter={false}
        />

        <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
          <Card className="border-brand-border">
            <CardContent className="p-4 flex items-center justify-between">
              <div>
                <p className="text-sm text-brand-muted">{t('workflows.executions.stats.total')}</p>
                <p className="text-2xl font-bold text-brand-foreground">{stats.total}</p>
              </div>
              <Clock className="h-8 w-8 text-brand-muted" />
            </CardContent>
          </Card>

          <Card className="border-brand-border">
            <CardContent className="p-4 flex items-center justify-between">
              <div>
                <p className="text-sm text-brand-muted">{t('workflows.executions.stats.queued')}</p>
                <p className="text-2xl font-bold text-amber-700">{stats.queued}</p>
              </div>
              <Clock className="h-8 w-8 text-amber-700" />
            </CardContent>
          </Card>

          <Card className="border-brand-border">
            <CardContent className="p-4 flex items-center justify-between">
              <div>
                <p className="text-sm text-brand-muted">
                  {t('workflows.executions.stats.completed')}
                </p>
                <p className="text-2xl font-bold text-brand-success">{stats.completed}</p>
              </div>
              <CheckCircle2 className="h-8 w-8 text-brand-success" />
            </CardContent>
          </Card>

          <Card className="border-brand-border">
            <CardContent className="p-4 flex items-center justify-between">
              <div>
                <p className="text-sm text-brand-muted">{t('workflows.executions.stats.failed')}</p>
                <p className="text-2xl font-bold text-brand-danger">{stats.failed}</p>
              </div>
              <XCircle className="h-8 w-8 text-brand-danger" />
            </CardContent>
          </Card>

          <Card className="border-brand-border">
            <CardContent className="p-4 flex items-center justify-between">
              <div>
                <p className="text-sm text-brand-muted">{t('workflows.executions.stats.running')}</p>
                <p className="text-2xl font-bold text-blue-600">{stats.running}</p>
              </div>
              <Play className="h-8 w-8 text-blue-600" />
            </CardContent>
          </Card>
        </div>

        <Card className="border-brand-border">
          <CardHeader>
            <CardTitle>{t('workflows.executions.listTitle')}</CardTitle>
          </CardHeader>
          <CardContent>
            {executionsLoading ? (
              <div className="text-center py-8 text-brand-muted">
                {t('workflows.executions.loading')}
              </div>
            ) : !executionsData?.executions?.length ? (
              <div className="text-center py-8 text-brand-muted">
                {t('workflows.executions.empty')}
              </div>
            ) : (
              <div className="space-y-3">
                {executionsData.executions.map((execution) => (
                  <Link
                    key={execution.id}
                    href={`/workflows/${workflowId}/executions/${execution.id}`}
                    className="block"
                  >
                    <div className="border border-brand-border rounded-lg p-4 hover:bg-brand-surface-muted transition-colors">
                      <div className="flex items-center justify-between">
                        <div className="flex-1">
                          <div className="flex items-center gap-3 mb-2">
                            <ExecutionStatusBadge status={execution.status as any} />
                            <span className="text-sm text-brand-muted">
                              {t('workflows.executions.labels.id')} {execution.id.slice(0, 8)}
                            </span>
                          </div>
                          <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
                            <div>
                              <span className="text-brand-muted">
                                {t('workflows.executions.labels.startedAt')}
                              </span>
                              <p className="text-brand-foreground">
                                {execution.startedAt
                                  ? formatDate(execution.startedAt)
                                  : formatDate(execution.createdAt)}
                              </p>
                            </div>
                            {execution.completedAt && (
                              <div>
                                <span className="text-brand-muted">
                                  {t('workflows.executions.labels.completedAt')}
                                </span>
                                <p className="text-brand-foreground">
                                  {formatDate(execution.completedAt)}
                                </p>
                              </div>
                            )}
                            <div>
                              <span className="text-brand-muted">
                                {t('workflows.executions.labels.duration')}
                              </span>
                              <p className="text-brand-foreground">
                                {formatDuration(execution.startedAt, execution.completedAt)}
                              </p>
                            </div>
                            {execution.error && (
                              <div>
                                <span className="text-brand-danger">
                                  {t('workflows.executions.labels.error')}
                                </span>
                                <p className="text-brand-danger text-xs truncate">
                                  {execution.error}
                                </p>
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </ProtectedRoute>
  );
}
