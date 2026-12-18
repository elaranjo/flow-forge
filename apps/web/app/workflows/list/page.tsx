'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { Plus, Play, Copy, Trash2, Power, PowerOff, History, Share2 } from 'lucide-react';
import { Button, Card, CardContent, CardHeader, CardTitle, Skeleton, Tabs, TabsList, TabsTrigger, useToast } from '@flowforge/ui';

import { ProtectedRoute } from '@/components/auth/protected-route';
import { WorkflowShareDialog } from '@/components/workflows/workflow-share-dialog';
import { trpc } from '@/lib/trpc';
import { useI18n } from '@/providers/i18n-provider';
import type { WorkflowStatus } from '@flowforge/types';

export default function WorkflowsListPage() {
  const { t, locale } = useI18n();
  const { toast } = useToast();
  const [statusFilter, setStatusFilter] = useState<string | undefined>();
  const [page, setPage] = useState(1);
  const [shareDialogOpen, setShareDialogOpen] = useState(false);
  const [selectedWorkflow, setSelectedWorkflow] = useState<{ id: string; name: string } | null>(null);
  const limit = 20;

  const { data: workflowsData, isLoading, error, refetch } = trpc.workflows.list.useQuery({
    status: statusFilter,
    page,
    limit,
  });

  const dateFormatter = useMemo(
    () =>
      new Intl.DateTimeFormat(locale === 'pt' ? 'pt-BR' : 'en-US', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
      }),
    [locale],
  );

  const formatDate = (value: Date | string) => dateFormatter.format(new Date(value));

  const deleteMutation = trpc.workflows.delete.useMutation({
    onSuccess: () => {
      toast({ title: t('workflows.list.toasts.deleteSuccess') });
      refetch();
    },
    onError: (error) => {
      toast({
        title: t('workflows.list.toasts.deleteError'),
        description: error.message,
        variant: 'destructive',
      });
    },
  });

  const activateMutation = trpc.workflows.activate.useMutation({
    onSuccess: () => {
      toast({ title: t('workflows.list.toasts.activateSuccess') });
      refetch();
    },
    onError: (error) => {
      toast({
        title: t('workflows.list.toasts.activateError'),
        description: error.message,
        variant: 'destructive',
      });
    },
  });

  const deactivateMutation = trpc.workflows.deactivate.useMutation({
    onSuccess: () => {
      toast({ title: t('workflows.list.toasts.deactivateSuccess') });
      refetch();
    },
    onError: (error) => {
      toast({
        title: t('workflows.list.toasts.deactivateError'),
        description: error.message,
        variant: 'destructive',
      });
    },
  });

  const cloneMutation = trpc.workflows.clone.useMutation({
    onSuccess: () => {
      toast({ title: t('workflows.list.toasts.cloneSuccess') });
      refetch();
    },
    onError: (error) => {
      toast({
        title: t('workflows.list.toasts.cloneError'),
        description: error.message,
        variant: 'destructive',
      });
    },
  });

  const executeMutation = trpc.workflows.execute.useMutation({
    onSuccess: (result: any) => {
      const isSuccess = 'success' in result ? result.success : (result.status === 'COMPLETED' || result.status === 'RUNNING' || result.status === 'QUEUED');
      if (isSuccess) {
        toast({ title: t('workflows.list.toasts.executeSuccess') });
      } else {
        toast({
          title: t('workflows.list.toasts.executeError'),
          description: result.error || t('workflows.list.toasts.executeUnknownError'),
          variant: 'destructive',
        });
      }
    },
    onError: (error) => {
      toast({
        title: t('workflows.list.toasts.executeError'),
        description: error.message,
        variant: 'destructive',
      });
    },
  });

  const getStatusBadge = (status: WorkflowStatus) => {
    const config: Record<WorkflowStatus, { label: string; className: string }> = {
      DRAFT: {
        label: t('workflows.status.DRAFT'),
        className: 'bg-brand-surface-muted text-brand-muted border-brand-border',
      },
      ACTIVE: {
        label: t('workflows.status.ACTIVE'),
        className: 'bg-brand-success-surface text-brand-success-foreground border-brand-success/30',
      },
      INACTIVE: {
        label: t('workflows.status.INACTIVE'),
        className: 'bg-brand-warning-surface text-brand-warning-foreground border-brand-warning/30',
      },
      ARCHIVED: {
        label: t('workflows.status.ARCHIVED'),
        className: 'bg-brand-surface-muted text-brand-muted border-brand-border',
      },
    };

    const { label, className } = config[status];
    return (
      <span className={`inline-flex items-center px-2 py-1 rounded-md text-xs font-medium border ${className}`}>
        {label}
      </span>
    );
  };

  if ((error as any)?.data?.code === 'FORBIDDEN') {
    return (
      <ProtectedRoute>
        <div className="p-4 space-y-6">
          <Card>
            <CardContent className="py-12 text-center space-y-4">
              <h1 className="text-2xl font-semibold tracking-tight">
                {t('crm.planGate.crmUnavailableTitle')}
              </h1>
              <p className="text-brand-muted max-w-md mx-auto">
                {t('crm.planGate.crmUnavailableDescription')}
              </p>
            </CardContent>
          </Card>
        </div>
      </ProtectedRoute>
    );
  }

  return (
    <ProtectedRoute>
      <div className="p-4 space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-brand-foreground">{t('workflows.title')}</h1>
            <p className="text-sm text-brand-muted">{t('workflows.list.description')}</p>
          </div>
          <Link href="/workflows/new">
            <Button className="gap-2">
              <Plus className="h-4 w-4" />
              {t('workflows.list.newButton')}
            </Button>
          </Link>
        </div>

        <Tabs
          value={statusFilter || 'ALL'}
          onValueChange={(val) => {
            setStatusFilter(val === 'ALL' ? undefined : val);
            setPage(1);
          }}
        >
          <TabsList variant="segmented">
            <TabsTrigger value="ALL">{t('workflows.list.filters.all')}</TabsTrigger>
            <TabsTrigger value="DRAFT">{t('workflows.list.filters.draft')}</TabsTrigger>
            <TabsTrigger value="ACTIVE">{t('workflows.list.filters.active')}</TabsTrigger>
            <TabsTrigger value="INACTIVE">{t('workflows.list.filters.inactive')}</TabsTrigger>
          </TabsList>
        </Tabs>

        <Card className="border-brand-border">
          <CardHeader>
            <CardTitle>{t('workflows.title')}</CardTitle>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <div className="space-y-3">
                {[1, 2, 3].map((i) => (
                  <div key={i} className="border border-brand-border rounded-lg p-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <Skeleton className="h-5 w-48" />
                      <Skeleton className="h-5 w-16" />
                    </div>
                    <Skeleton className="h-4 w-72" />
                    <Skeleton className="h-3 w-40" />
                  </div>
                ))}
              </div>
            ) : !workflowsData?.workflows?.length ? (
              <div className="text-center py-8 text-brand-muted">{t('workflows.list.empty')}</div>
            ) : (
              <div className="space-y-3">
                {workflowsData.workflows.map((workflow: any) => (
                  <div
                    key={workflow.id}
                    className="border border-brand-border rounded-lg p-4 hover:bg-brand-surface-muted transition-colors"
                  >
                    <div className="flex items-start justify-between">
                      <div className="flex-1">
                        <div className="flex items-center gap-3 mb-2">
                          <Link href={`/workflows/${workflow.id}`}>
                            <h3 className="font-medium text-brand-foreground hover:text-brand-primary">
                              {workflow.name}
                            </h3>
                          </Link>
                          {getStatusBadge(workflow.status)}
                        </div>
                        {workflow.description && (
                          <p className="text-sm text-brand-muted mb-3">{workflow.description}</p>
                        )}
                        <div className="flex items-center gap-4 text-xs text-brand-muted">
                          <span>
                            {t('workflows.list.details.createdAt', {
                              date: formatDate(workflow.createdAt),
                            })}
                          </span>
                          <span>•</span>
                          <span>
                            {t('workflows.list.details.version', { version: workflow.version })}
                          </span>
                          <span>•</span>
                          <span>
                            {t('workflows.list.details.executions', {
                              count: workflow._count?.executions || 0,
                            })}
                          </span>
                          {workflow.creator && (
                            <>
                              <span>•</span>
                              <span>
                                {t('workflows.list.details.createdBy', {
                                  author: workflow.creator.name || workflow.creator.email,
                                })}
                              </span>
                            </>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        <Link href={`/workflows/builder?id=${workflow.id}`}>
                          <Button
                            variant="ghost"
                            size="sm"
                            title={t('workflows.list.actions.edit')}
                          >
                            <svg
                              className="h-4 w-4"
                              fill="none"
                              stroke="currentColor"
                              viewBox="0 0 24 24"
                            >
                              <path
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                strokeWidth={2}
                                d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"
                              />
                            </svg>
                          </Button>
                        </Link>

                        <Link href={`/workflows/${workflow.id}/executions`}>
                          <Button
                            variant="ghost"
                            size="sm"
                            title={t('workflows.list.actions.history')}
                          >
                            <History className="h-4 w-4" />
                          </Button>
                        </Link>

                        {workflow.status === 'ACTIVE' && (
                          <Button
                            variant="ghost"
                            size="sm"
                            title={t('workflows.list.actions.execute')}
                            onClick={() => {
                              executeMutation.mutate({
                                workflowId: workflow.id,
                                context: {
                                  tenantId: '',
                                },
                              });
                            }}
                            disabled={executeMutation.isPending}
                          >
                            <Play className="h-4 w-4" />
                          </Button>
                        )}

                        <Button
                          variant="ghost"
                          size="sm"
                          title={t('workflows.list.actions.clone')}
                          onClick={() => {
                            const name = window.prompt(
                              t('workflows.list.clonePrompt'),
                              `${workflow.name}${t('workflows.list.cloneDefaultSuffix')}`,
                            );
                            if (name) {
                              cloneMutation.mutate({ id: workflow.id, name });
                            }
                          }}
                          disabled={cloneMutation.isPending}
                        >
                          <Copy className="h-4 w-4" />
                        </Button>

                        {workflow.status === 'DRAFT' || workflow.status === 'INACTIVE' ? (
                          <Button
                            variant="ghost"
                            size="sm"
                            title={t('workflows.list.actions.activate')}
                            onClick={() => activateMutation.mutate({ id: workflow.id })}
                            disabled={activateMutation.isPending}
                          >
                            <Power className="h-4 w-4 text-brand-success" />
                          </Button>
                        ) : workflow.status === 'ACTIVE' ? (
                          <Button
                            variant="ghost"
                            size="sm"
                            title={t('workflows.list.actions.deactivate')}
                            onClick={() => deactivateMutation.mutate({ id: workflow.id })}
                            disabled={deactivateMutation.isPending}
                          >
                            <PowerOff className="h-4 w-4 text-yellow-600" />
                          </Button>
                        ) : null}

                        <Button
                          variant="ghost"
                          size="sm"
                          title={t('workflows.list.actions.share')}
                          onClick={() => {
                            setSelectedWorkflow({ id: workflow.id, name: workflow.name });
                            setShareDialogOpen(true);
                          }}
                        >
                          <Share2 className="h-4 w-4" />
                        </Button>

                        <Button
                          variant="ghost"
                          size="sm"
                          title={t('workflows.list.actions.delete')}
                          onClick={() => {
                            if (confirm(t('workflows.list.confirmDelete'))) {
                              deleteMutation.mutate({ id: workflow.id });
                            }
                          }}
                          disabled={deleteMutation.isPending}
                        >
                          <Trash2 className="h-4 w-4 text-brand-danger" />
                        </Button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {workflowsData && workflowsData.pagination.totalPages > 1 && (
              <div className="flex items-center justify-between mt-6 pt-6 border-t border-brand-border">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  disabled={page === 1}
                >
                  {t('workflows.list.pagination.previous')}
                </Button>
                <span className="text-sm text-brand-muted">
                  {t('workflows.list.pagination.label', {
                    page,
                    pages: workflowsData.pagination.totalPages,
                  })}
                </span>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setPage((p) => Math.min(workflowsData.pagination.totalPages, p + 1))}
                  disabled={page >= workflowsData.pagination.totalPages}
                >
                  {t('workflows.list.pagination.next')}
                </Button>
              </div>
            )}
          </CardContent>
        </Card>

        {selectedWorkflow && (
          <WorkflowShareDialog
            open={shareDialogOpen}
            onOpenChange={setShareDialogOpen}
            workflowId={selectedWorkflow.id}
            workflowName={selectedWorkflow.name}
          />
        )}
      </div>
    </ProtectedRoute>
  );
}
