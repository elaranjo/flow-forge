'use client';

import { useState, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { Plus, Search, Edit, Trash2, MoreVertical } from 'lucide-react';
import { Card, CardHeader, CardTitle, CardDescription, CardContent, Button, Badge, useToast } from '@flowforge/ui';
import { ProtectedRoute } from '@/components/auth/protected-route';
import { useI18n } from '@/providers/i18n-provider';
import { usePermissions } from '@/hooks/use-permissions';
import { trpc } from '@/lib/trpc';
import { TenantFormDialog } from './tenant-form-dialog';
import { TenantDeleteDialog } from './tenant-delete-dialog';
import type { TenantPlan } from '@flowforge/types';

interface TenantWithCounts {
  id: string;
  name: string;
  slug: string;
  domain: string | null;
  plan: TenantPlan;
  language: string | null;
  createdAt: Date;
  _count: {
    users: number;
    leads: number;
    deals: number;
  };
}

export default function AdminTenantsPage() {
  const router = useRouter();
  const { t } = useI18n();
  const { toast } = useToast();
  const { isRoot } = usePermissions();

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedPlan, setSelectedPlan] = useState<TenantPlan | 'all'>('all');
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const [selectedTenant, setSelectedTenant] = useState<TenantWithCounts | null>(null);

  const { data, isLoading, refetch } = trpc.admin.tenants.list.useQuery(
    {
      search: searchQuery || undefined,
      plan: selectedPlan === 'all' ? undefined : selectedPlan,
      limit: 50,
    },
    { enabled: isRoot }
  );

  const createMutation = (trpc.admin.tenants.create.useMutation as any)({
    onSuccess: () => {
      toast({
        variant: 'success',
        title: t('admin.tenants.toasts.createdTitle'),
        description: t('admin.tenants.toasts.createdDescription'),
      });
      refetch();
      setIsFormOpen(false);
      setSelectedTenant(null);
    },
    onError: (error: any) => {
      toast({
        variant: 'error',
        title: t('admin.tenants.toasts.errorTitle'),
        description: error.message,
      });
    },
  });

  const updateMutation = (trpc.admin.tenants.update.useMutation as any)({
    onSuccess: () => {
      toast({
        variant: 'success',
        title: t('admin.tenants.toasts.updatedTitle'),
        description: t('admin.tenants.toasts.updatedDescription'),
      });
      refetch();
      setIsFormOpen(false);
      setSelectedTenant(null);
    },
    onError: (error: any) => {
      toast({
        variant: 'error',
        title: t('admin.tenants.toasts.errorTitle'),
        description: error.message,
      });
    },
  });

  const deleteMutation = (trpc.admin.tenants.delete.useMutation as any)({
    onSuccess: () => {
      toast({
        variant: 'success',
        title: t('admin.tenants.toasts.deletedTitle'),
        description: t('admin.tenants.toasts.deletedDescription'),
      });
      refetch();
      setIsDeleteOpen(false);
      setSelectedTenant(null);
    },
    onError: (error: any) => {
      toast({
        variant: 'error',
        title: t('admin.tenants.toasts.errorTitle'),
        description: error.message,
      });
    },
  });

  const tenants = useMemo(() => {
    const items = (data?.items ?? []) as any[];
    return items.map((item) => ({
      ...item,
      createdAt: new Date(item.createdAt),
    }));
  }, [data?.items]);

  const handleCreate = () => {
    setSelectedTenant(null);
    setIsFormOpen(true);
  };

  const handleEdit = (tenant: TenantWithCounts) => {
    setSelectedTenant(tenant);
    setIsFormOpen(true);
  };

  const handleDelete = (tenant: TenantWithCounts) => {
    setSelectedTenant(tenant);
    setIsDeleteOpen(true);
  };

  const handleFormSubmit = (formData: any) => {
    if (selectedTenant) {
      updateMutation.mutate({
        tenantId: selectedTenant.id,
        data: formData,
      });
    } else {
      createMutation.mutate(formData);
    }
  };

  const handleDeleteConfirm = () => {
    if (selectedTenant) {
      deleteMutation.mutate({ tenantId: selectedTenant.id });
    }
  };

  if (!isRoot) {
    return (
      <ProtectedRoute>
        <div className="p-6 text-center">
          <h1 className="text-2xl font-bold text-brand-foreground mb-2">
            {t('admin.accessDenied.title')}
          </h1>
          <p className="text-brand-muted">{t('admin.accessDenied.description')}</p>
        </div>
      </ProtectedRoute>
    );
  }

  return (
    <ProtectedRoute>
      <div className="p-6 space-y-6">
        {/* Header */}
        <div>
          <div className="flex items-center justify-between mb-4">
            <div>
              <h1 className="text-3xl font-bold text-brand-foreground">
                {t('admin.tenants.title')}
              </h1>
              <p className="text-brand-muted">{t('admin.tenants.description')}</p>
            </div>
            <Button onClick={handleCreate}>
              <Plus className="h-4 w-4 mr-2" />
              {t('admin.tenants.createButton')}
            </Button>
          </div>
        </div>

        {/* Filters */}
        <Card>
          <CardContent className="pt-6">
            <div className="flex gap-4 items-end">
              <div className="flex-1">
                <label className="block text-sm font-medium text-brand-foreground mb-2">
                  {t('common.actions.search')}
                </label>
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-brand-muted" />
                  <input
                    type="text"
                    placeholder={t('admin.tenants.searchPlaceholder')}
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full rounded-[3px] border border-brand-border bg-brand-surface pl-10 pr-4 py-2 text-sm text-brand-foreground placeholder:text-brand-muted focus:border-brand-primary focus:outline-none focus:ring-1 focus:ring-brand-primary"
                  />
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium text-brand-foreground mb-2">
                  {t('admin.tenants.filters.plan')}
                </label>
                <select
                  value={selectedPlan}
                  onChange={(e) => setSelectedPlan(e.target.value as TenantPlan | 'all')}
                  className="rounded-[3px] border border-brand-border bg-brand-surface px-4 py-2 text-sm text-brand-foreground focus:border-brand-primary focus:outline-none focus:ring-1 focus:ring-brand-primary"
                >
                  <option value="all">{t('admin.tenants.filters.allPlans')}</option>
                  <option value="ESSENTIAL">{t('admin.tenants.planLabels.ESSENTIAL')}</option>
                  <option value="PRO">{t('admin.tenants.planLabels.PRO')}</option>
                  <option value="ENTERPRISE">{t('admin.tenants.planLabels.ENTERPRISE')}</option>
                </select>
              </div>
              {(searchQuery || selectedPlan !== 'all') && (
                <Button
                  variant="outline"
                  onClick={() => {
                    setSearchQuery('');
                    setSelectedPlan('all');
                  }}
                >
                  {t('admin.tenants.filters.clear')}
                </Button>
              )}
            </div>
          </CardContent>
        </Card>

        {/* Tenants Table */}
        <Card>
          <CardContent className="p-0">
            {isLoading ? (
              <div className="p-8 text-center text-brand-muted">
                {t('common.loading')}
              </div>
            ) : tenants.length === 0 ? (
              <div className="p-8 text-center">
                <h3 className="text-lg font-semibold text-brand-foreground mb-2">
                  {t('admin.tenants.emptyTitle')}
                </h3>
                <p className="text-brand-muted mb-4">{t('admin.tenants.emptyDescription')}</p>
                <Button onClick={handleCreate}>
                  <Plus className="h-4 w-4 mr-2" />
                  {t('admin.tenants.createButton')}
                </Button>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead className="border-b border-brand-border bg-brand-surface-muted">
                    <tr>
                      <th className="px-6 py-3 text-left text-xs font-medium text-brand-muted uppercase tracking-wider font-mono">
                        {t('admin.tenants.table.tenant')}
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-brand-muted uppercase tracking-wider font-mono">
                        {t('admin.tenants.table.plan')}
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-brand-muted uppercase tracking-wider font-mono">
                        {t('admin.tenants.table.language')}
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-brand-muted uppercase tracking-wider font-mono">
                        {t('admin.tenants.table.counts')}
                      </th>
                      <th className="px-6 py-3 text-left text-xs font-medium text-brand-muted uppercase tracking-wider font-mono">
                        {t('admin.tenants.table.createdAt')}
                      </th>
                      <th className="px-6 py-3 text-right text-xs font-medium text-brand-muted uppercase tracking-wider font-mono">
                        {t('admin.tenants.table.actions')}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-brand-border">
                    {tenants.map((tenant) => (
                      <tr key={tenant.id} className="hover:bg-brand-surface-muted transition-colors">
                        <td className="px-6 py-4 whitespace-nowrap">
                          <div>
                            <div className="text-sm font-medium text-brand-foreground font-semibold">
                              {tenant.name}
                            </div>
                            <div className="text-xs text-brand-muted font-mono">{tenant.slug}</div>
                            {tenant.domain && (
                              <div className="text-xs text-brand-muted">{tenant.domain}</div>
                            )}
                          </div>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap">
                          <Badge variant={tenant.plan === 'ENTERPRISE' ? 'magenta' : tenant.plan === 'PRO' ? 'cyan' : 'secondary'}>
                            {t(`admin.tenants.planLabels.${tenant.plan}`)}
                          </Badge>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-brand-foreground font-mono uppercase text-xs">
                          {t(`admin.tenants.languageLabels.${tenant.language}`)}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-brand-muted">
                          <div className="flex gap-2">
                            <span>{t('admin.tenants.table.users', { count: tenant._count.users })}</span>
                            <span>•</span>
                            <span>{t('admin.tenants.table.leads', { count: tenant._count.leads })}</span>
                            <span>•</span>
                            <span>{t('admin.tenants.table.deals', { count: tenant._count.deals })}</span>
                          </div>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-sm text-brand-muted">
                          {tenant.createdAt.toLocaleDateString()}
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap text-right text-sm font-medium">
                          <div className="flex items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => handleEdit(tenant)}
                              className="text-brand-muted hover:text-brand-foreground transition-colors"
                              title={t('common.actions.edit')}
                            >
                              <Edit className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDelete(tenant)}
                              className="text-brand-muted hover:text-red-600 transition-colors"
                              title={t('common.actions.delete')}
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Dialogs */}
        <TenantFormDialog
          isOpen={isFormOpen}
          tenant={selectedTenant as any}
          onClose={() => {
            setIsFormOpen(false);
            setSelectedTenant(null);
          }}
          onSubmit={handleFormSubmit}
          isSubmitting={createMutation.isPending || updateMutation.isPending}
        />

        <TenantDeleteDialog
          isOpen={isDeleteOpen}
          tenant={selectedTenant as any}
          onClose={() => {
            setIsDeleteOpen(false);
            setSelectedTenant(null);
          }}
          onConfirm={handleDeleteConfirm}
          isDeleting={deleteMutation.isPending}
        />
      </div>
    </ProtectedRoute>
  );
}
