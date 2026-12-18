'use client';

import { useState } from 'react';
import { Card, CardContent, Button, Badge } from '@flowforge/ui';
import { ProtectedRoute } from '@/components/auth/protected-route';
import { trpc } from '@/lib/trpc';
import { useI18n } from '@/providers/i18n-provider';
import { CheckCircle2, Clock, XCircle, User, Calendar, ChevronRight } from 'lucide-react';
import Link from 'next/link';
// WorkflowUserTaskStatus values match this file's TaskStatus exactly
import type { WorkflowUserTaskStatus } from '@flowforge/types';

type TaskStatus = WorkflowUserTaskStatus;

export default function WorkflowTasksPage() {
  const { t, locale } = useI18n();
  const [statusFilter, setStatusFilter] = useState<string>('');
  const [page, setPage] = useState(1);

  const { data, isLoading, refetch } = trpc.workflows.listUserTasks.useQuery({
    status: statusFilter || undefined,
    page,
    limit: 20,
  });

  const statusConfig: Record<TaskStatus, { label: string; color: string; icon: any }> = {
    PENDING: {
      label: t('legacy.workflows.tasks.statuses.PENDING'),
      color: 'bg-yellow-100 text-yellow-800',
      icon: Clock,
    },
    IN_PROGRESS: {
      label: t('legacy.workflows.tasks.statuses.IN_PROGRESS'),
      color: 'bg-blue-100 text-blue-800',
      icon: Clock,
    },
    COMPLETED: {
      label: t('legacy.workflows.tasks.statuses.COMPLETED'),
      color: 'bg-green-100 text-green-800',
      icon: CheckCircle2,
    },
    CANCELLED: {
      label: t('legacy.workflows.tasks.statuses.CANCELLED'),
      color: 'bg-gray-100 text-gray-800',
      icon: XCircle,
    },
  };

  const formatDate = (date: Date | string | null) => {
    if (!date) return '-';
    return new Date(date).toLocaleDateString(locale === 'pt' ? 'pt-BR' : locale === 'es' ? 'es-ES' : 'en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const getStatusBadge = (status: TaskStatus) => {
    const config = statusConfig[status];
    const Icon = config.icon;
    return (
      <Badge className={`${config.color} flex items-center gap-1`}>
        <Icon className="h-3 w-3" />
        {config.label}
      </Badge>
    );
  };

  return (
    <ProtectedRoute>
      <div className="p-6 space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold tracking-tight">{t('legacy.workflows.tasks.title')}</h1>
            <p className="text-sm text-brand-muted mt-1">
              {t('legacy.workflows.tasks.description')}
            </p>
          </div>
        </div>

        {/* Filters */}
        <Card>
          <CardContent className="pt-6">
            <div className="flex gap-4 items-center">
              <div className="flex gap-2">
                <Button
                  variant={statusFilter === '' ? 'default' : 'outline'}
                  size="sm"
                  onClick={() => setStatusFilter('')}
                >
                  {t('legacy.workflows.tasks.filters.all')}
                </Button>
                <Button
                  variant={statusFilter === 'PENDING' ? 'default' : 'outline'}
                  size="sm"
                  onClick={() => setStatusFilter('PENDING')}
                >
                  {t('legacy.workflows.tasks.filters.pending')}
                </Button>
                <Button
                  variant={statusFilter === 'IN_PROGRESS' ? 'default' : 'outline'}
                  size="sm"
                  onClick={() => setStatusFilter('IN_PROGRESS')}
                >
                  {t('legacy.workflows.tasks.filters.inProgress')}
                </Button>
                <Button
                  variant={statusFilter === 'COMPLETED' ? 'default' : 'outline'}
                  size="sm"
                  onClick={() => setStatusFilter('COMPLETED')}
                >
                  {t('legacy.workflows.tasks.filters.completed')}
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Tasks List */}
        {isLoading ? (
          <Card>
            <CardContent className="p-8 text-center">
              <p className="text-brand-muted">{t('legacy.workflows.tasks.loading')}</p>
            </CardContent>
          </Card>
        ) : !data?.tasks || data.tasks.length === 0 ? (
          <Card>
            <CardContent className="p-8 text-center">
              <p className="text-brand-muted">{t('legacy.workflows.tasks.empty')}</p>
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-4">
            {data.tasks.map((task: any) => (
              <Card key={task.id} className="hover:shadow-md transition-shadow">
                <CardContent className="p-6">
                  <div className="flex items-start justify-between">
                    <div className="flex-1 space-y-3">
                      {/* Task Header */}
                      <div className="flex items-start justify-between">
                        <div className="flex-1">
                          <div className="flex items-center gap-3 mb-2">
                            <h3 className="text-lg font-semibold">{task.title}</h3>
                            {getStatusBadge(task.status)}
                          </div>
                          {task.description && (
                            <p className="text-sm text-brand-muted">{task.description}</p>
                          )}
                        </div>
                      </div>

                      {/* Task Metadata */}
                      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-sm">
                        <div className="flex items-center gap-2">
                          <User className="h-4 w-4 text-brand-muted" />
                          <div>
                            <p className="text-xs text-brand-muted">{t('legacy.workflows.tasks.workflow')}</p>
                            <p className="font-medium">{task.execution.workflow.name}</p>
                          </div>
                        </div>

                        {task.assignee && (
                          <div className="flex items-center gap-2">
                            <User className="h-4 w-4 text-brand-muted" />
                            <div>
                              <p className="text-xs text-brand-muted">{t('legacy.workflows.tasks.assignedTo')}</p>
                              <p className="font-medium">{task.assignee.name || task.assignee.email}</p>
                            </div>
                          </div>
                        )}

                        <div className="flex items-center gap-2">
                          <Calendar className="h-4 w-4 text-brand-muted" />
                          <div>
                            <p className="text-xs text-brand-muted">{t('legacy.workflows.tasks.created')}</p>
                            <p className="font-medium">{formatDate(task.createdAt)}</p>
                          </div>
                        </div>

                        {task.dueDate && (
                          <div className="flex items-center gap-2">
                            <Calendar className="h-4 w-4 text-brand-muted" />
                            <div>
                              <p className="text-xs text-brand-muted">{t('legacy.workflows.tasks.dueDate')}</p>
                              <p className="font-medium text-red-600">{formatDate(task.dueDate)}</p>
                            </div>
                          </div>
                        )}
                      </div>

                      {/* Task Actions */}
                      {task.status === 'PENDING' || task.status === 'IN_PROGRESS' ? (
                        <div className="flex gap-2 pt-2">
                          <Link href={`/workflows/tasks/${task.id}`}>
                            <Button size="sm" className="flex items-center gap-1">
                              {t('legacy.workflows.tasks.completeTask')}
                              <ChevronRight className="h-4 w-4" />
                            </Button>
                          </Link>
                        </div>
                      ) : task.status === 'COMPLETED' && task.result ? (
                        <div className="pt-2">
                          <p className="text-xs text-brand-muted mb-1">{t('legacy.workflows.tasks.result')}</p>
                          <pre className="text-xs bg-gray-50 p-2 rounded border overflow-x-auto">
                            {JSON.stringify(task.result, null, 2)}
                          </pre>
                        </div>
                      ) : null}
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))}

            {/* Pagination */}
            {data.pagination.totalPages > 1 && (
              <div className="flex items-center justify-center gap-2 pt-4">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page === 1}
                  onClick={() => setPage(page - 1)}
                >
                  {t('legacy.workflows.tasks.pagination.previous')}
                </Button>
                <span className="text-sm text-brand-muted">
                  {t('legacy.workflows.tasks.pagination.pageOf', {
                    page,
                    pages: data.pagination.totalPages,
                  })}
                </span>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page === data.pagination.totalPages}
                  onClick={() => setPage(page + 1)}
                >
                  {t('legacy.workflows.tasks.pagination.next')}
                </Button>
              </div>
            )}
          </div>
        )}
      </div>
    </ProtectedRoute>
  );
}
