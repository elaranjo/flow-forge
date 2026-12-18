'use client';

import { useMemo, useCallback } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft, Edit, Play, History } from 'lucide-react';
import { Button, Card, CardContent, CardHeader, CardTitle, useToast } from '@flowforge/ui';

import { ProtectedRoute } from '@/components/auth/protected-route';
import { trpc } from '@/lib/trpc';
import { useI18n } from '@/providers/i18n-provider';

export default function WorkflowViewPage() {
  const params = useParams();
  const router = useRouter();
  const { toast } = useToast();
  const { t, locale } = useI18n();
  const workflowId = params.id as string;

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

  const formatDateTime = (value: Date | string) => dateTimeFormatter.format(new Date(value));

  const { data: workflow, isLoading } = trpc.workflows.get.useQuery({
    id: workflowId,
  });

  const getNodeTypeLabel = useCallback(
    (type: string) => {
      const key = `workflows.form.nodeTypes.${type}`;
      const label = t(key);
      return label === key ? type : label;
    },
    [t],
  );

  const executeMutation = trpc.workflows.execute.useMutation({
    onSuccess: (result: any) => {
      const isSuccess = 'success' in result ? result.success : (result.status === 'COMPLETED' || result.status === 'RUNNING' || result.status === 'QUEUED');
      if (isSuccess) {
        toast({
          title: t('workflows.view.toasts.executeSuccessTitle'),
          description: t('workflows.view.toasts.executeSuccessDescription'),
        });
        router.push(`/workflows/${workflowId}/executions`);
      } else {
        toast({
          title: t('workflows.view.toasts.executeErrorTitle'),
          description: result.error || t('workflows.list.toasts.executeUnknownError'),
          variant: 'destructive',
        });
      }
    },
    onError: (error) => {
      toast({
        title: t('workflows.view.toasts.executeErrorTitle'),
        description: error.message,
        variant: 'destructive',
      });
    },
  });

  const getStatusBadge = (status: string) => {
    const config: Record<string, { label: string; className: string }> = {
      DRAFT: {
        label: t('workflows.status.DRAFT'),
        className: 'bg-gray-500/10 text-gray-600 border-gray-500/20',
      },
      ACTIVE: {
        label: t('workflows.status.ACTIVE'),
        className: 'bg-brand-success/10 text-brand-success border-brand-success/20',
      },
      INACTIVE: {
        label: t('workflows.status.INACTIVE'),
        className: 'bg-yellow-500/10 text-yellow-600 border-yellow-500/20',
      },
      ARCHIVED: {
        label: t('workflows.status.ARCHIVED'),
        className: 'bg-gray-500/10 text-gray-600 border-gray-500/20',
      },
    };

    const { label, className } = config[status] || config.DRAFT;
    return (
      <span className={`inline-flex items-center px-2 py-1 rounded-md text-xs font-medium border ${className}`}>
        {label}
      </span>
    );
  };

  if (isLoading) {
    return (
      <ProtectedRoute>
        <div className="p-4 text-center py-8 text-brand-muted">{t('workflows.view.loading')}</div>
      </ProtectedRoute>
    );
  }

  if (!workflow) {
    return (
      <ProtectedRoute>
        <div className="p-4 text-center py-8 text-brand-muted">{t('workflows.view.notFound')}</div>
      </ProtectedRoute>
    );
  }

  const definition = workflow.definition as any;
  const nodes = definition?.nodes || [];
  const edges = definition?.edges || [];

  return (
    <ProtectedRoute>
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
              <div className="flex items-center gap-3">
                <h1 className="text-2xl font-bold text-brand-foreground">{workflow.name}</h1>
                {getStatusBadge(workflow.status)}
              </div>
              {workflow.description && (
                <p className="text-sm text-brand-muted mt-1">{workflow.description}</p>
              )}
            </div>
          </div>

          <div className="flex gap-2">
            <Link href={`/workflows/builder?id=${workflowId}`}>
              <Button variant="outline" size="sm" className="gap-2">
                <Edit className="h-4 w-4" />
                {t('workflows.view.edit')}
              </Button>
            </Link>
            <Link href={`/workflows/${workflowId}/executions`}>
              <Button variant="outline" size="sm" className="gap-2">
                <History className="h-4 w-4" />
                {t('workflows.view.history')}
              </Button>
            </Link>
            {workflow.status === 'ACTIVE' && (
              <Button
                size="sm"
                className="gap-2"
                onClick={() => {
                  executeMutation.mutate({
                    workflowId,
                    context: { tenantId: '' },
                  });
                }}
                disabled={executeMutation.isPending}
              >
                <Play className="h-4 w-4" />
                {t('workflows.view.execute')}
              </Button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <Card className="border-brand-border">
            <CardContent className="p-4">
              <p className="text-sm text-brand-muted">{t('workflows.view.cards.version')}</p>
              <p className="text-2xl font-bold text-brand-foreground">{workflow.version}</p>
            </CardContent>
          </Card>

          <Card className="border-brand-border">
            <CardContent className="p-4">
              <p className="text-sm text-brand-muted">{t('workflows.view.cards.nodes')}</p>
              <p className="text-2xl font-bold text-brand-foreground">{nodes.length}</p>
            </CardContent>
          </Card>

          <Card className="border-brand-border">
            <CardContent className="p-4">
              <p className="text-sm text-brand-muted">{t('workflows.view.cards.edges')}</p>
              <p className="text-2xl font-bold text-brand-foreground">{edges.length}</p>
            </CardContent>
          </Card>

          <Card className="border-brand-border">
            <CardContent className="p-4">
              <p className="text-sm text-brand-muted">{t('workflows.view.cards.executions')}</p>
              <p className="text-2xl font-bold text-brand-foreground">
                {workflow.executions?.length || 0}
              </p>
            </CardContent>
          </Card>
        </div>

        <Card className="border-brand-border">
          <CardHeader>
            <CardTitle>{t('workflows.view.nodesTitle', { count: nodes.length })}</CardTitle>
          </CardHeader>
          <CardContent>
            {nodes.length === 0 ? (
              <div className="text-center py-8 text-brand-muted">{t('workflows.view.nodesEmpty')}</div>
            ) : (
              <div className="space-y-3">
                {nodes.map((node: any, index: number) => (
                  <div key={node.id} className="border border-brand-border rounded-lg p-4">
                    <div className="flex items-center gap-2 mb-2">
                      <span className="text-xs font-mono text-brand-muted">{index + 1}</span>
                      <h4 className="font-medium text-brand-foreground">{node.name}</h4>
                      <span className="text-xs px-2 py-1 rounded bg-brand-surface-muted text-brand-muted">
                        {getNodeTypeLabel(node.type)}
                      </span>
                    </div>
                    {node.description && (
                      <p className="text-sm text-brand-muted mb-2">{node.description}</p>
                    )}
                    <p className="text-xs text-brand-muted">
                      {t('workflows.view.info.id')} {node.id}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="border-brand-border">
          <CardHeader>
            <CardTitle>{t('workflows.view.edgesTitle', { count: edges.length })}</CardTitle>
          </CardHeader>
          <CardContent>
            {edges.length === 0 ? (
              <div className="text-center py-8 text-brand-muted">{t('workflows.view.edgesEmpty')}</div>
            ) : (
              <div className="space-y-2">
                {edges.map((edge: any) => {
                  const sourceNode = nodes.find((n: any) => n.id === edge.source);
                  const targetNode = nodes.find((n: any) => n.id === edge.target);
                  return (
                    <div key={edge.id} className="border border-brand-border rounded-lg p-3">
                      <div className="text-sm">
                        <span className="text-brand-foreground">{sourceNode?.name}</span>
                        <span className="text-brand-muted mx-2">→</span>
                        <span className="text-brand-foreground">{targetNode?.name}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="border-brand-border">
          <CardHeader>
            <CardTitle>{t('workflows.view.infoTitle')}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            <div className="flex justify-between">
              <span className="text-brand-muted">{t('workflows.view.info.createdAt')}</span>
              <span className="text-brand-foreground">{formatDateTime(workflow.createdAt)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-brand-muted">{t('workflows.view.info.updatedAt')}</span>
              <span className="text-brand-foreground">{formatDateTime(workflow.updatedAt)}</span>
            </div>
            {workflow.creator && (
              <div className="flex justify-between">
                <span className="text-brand-muted">{t('workflows.view.info.createdBy')}</span>
                <span className="text-brand-foreground">
                  {workflow.creator.name || workflow.creator.email}
                </span>
              </div>
            )}
            <div className="flex justify-between">
              <span className="text-brand-muted">{t('workflows.view.info.id')}</span>
              <span className="text-brand-foreground font-mono text-xs">{workflow.id}</span>
            </div>
          </CardContent>
        </Card>
      </div>
    </ProtectedRoute>
  );
}
