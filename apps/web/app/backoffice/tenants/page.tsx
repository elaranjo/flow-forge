'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Plus,
  Search,
  Building2,
  Users,
  Eye,
  Trash2,
  Settings2,
  ExternalLink,
  Shield,
  Layers,
  Sparkles,
  PowerOff,
  RotateCcw,
  AlertTriangle,
} from 'lucide-react';
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
  Button,
  Badge,
} from '@flowforge/ui';
import { toast } from 'sonner';
import { trpc } from '@/lib/trpc';
import { usePermissions } from '@/hooks/use-permissions';
import { TenantProvisionDialog } from './tenant-provision-dialog';
import { TenantCredentialsDialog } from './tenant-credentials-dialog';
import { TenantManageDialog } from './tenant-manage-dialog';
import type { TenantPlan, TenantStatus } from '@flowforge/types';

export default function BackofficeTenantsPage() {
  const router = useRouter();
  const { isRoot } = usePermissions();

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedPlan, setSelectedPlan] = useState<TenantPlan | 'all'>('all');
  const [selectedStatus, setSelectedStatus] = useState<TenantStatus | 'all'>('all');
  const [isProvisionOpen, setIsProvisionOpen] = useState(false);
  const [manageTenantId, setManageTenantId] = useState<string | null>(null);
  const [createdCredentials, setCreatedCredentials] = useState<{
    tenantName: string;
    tenantSlug: string;
    adminName: string;
    adminEmail: string;
    initialPassword?: string;
    activationLink?: string;
  } | null>(null);

  const [tenantToDelete, setTenantToDelete] = useState<{ id: string; name: string } | null>(null);
  const [tenantToDeactivate, setTenantToDeactivate] = useState<{ id: string; name: string } | null>(null);

  const { data, isLoading, refetch } = trpc.admin.tenants.list.useQuery(
    {
      search: searchQuery || undefined,
      plan: selectedPlan === 'all' ? undefined : selectedPlan,
      status: selectedStatus === 'all' ? undefined : selectedStatus,
      limit: 50,
    },
    { enabled: isRoot }
  );

  const provisionMutation = (trpc.admin.tenants.provision as any).useMutation({
    onSuccess: (res: any) => {
      toast.success(`Organização "${res.tenant.name}" provisionada com sucesso!`);
      refetch();
      setIsProvisionOpen(false);
      setCreatedCredentials({
        tenantName: res.tenant.name,
        tenantSlug: res.tenant.slug,
        adminName: res.user.name ?? '',
        adminEmail: res.user.email,
        initialPassword: res.initialPassword,
        activationLink: res.activationLink,
      });
    },
    onError: (error: any) => {
      toast.error(error.message || 'Erro ao provisionar organização');
    },
  });

  const softDeleteMutation = (trpc.admin.tenants.softDelete as any).useMutation({
    onSuccess: () => {
      toast.success('Organização desativada com sucesso! O acesso foi suspenso.');
      refetch();
      setTenantToDeactivate(null);
    },
    onError: (error: any) => {
      toast.error(error.message || 'Erro ao desativar organização');
    },
  });

  const restoreMutation = (trpc.admin.tenants.restore as any).useMutation({
    onSuccess: () => {
      toast.success('Organização reativada com sucesso!');
      refetch();
    },
    onError: (error: any) => {
      toast.error(error.message || 'Erro ao reativar organização');
    },
  });

  const deleteMutation = (trpc.admin.tenants.delete as any).useMutation({
    onSuccess: () => {
      toast.success('Organização e todos os seus dados foram permanentemente excluídos.');
      refetch();
      setTenantToDelete(null);
    },
    onError: (error: any) => {
      toast.error(error.message || 'Erro ao excluir organização');
    },
  });

  const handleImpersonate = (tenant: { id: string; name: string }) => {
    toast.info(`Acessando workspace de ${tenant.name}...`);
    router.push('/forge');
  };

  const tenants = data?.items ?? [];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-brand-foreground">
            Gestão de Organizações (Tenants)
          </h1>
          <p className="text-sm text-brand-muted mt-1">
            Provisione e administre todos os workspaces empresariais, usuários e configurações da plataforma.
          </p>
        </div>
        <Button
          onClick={() => setIsProvisionOpen(true)}
          className="inline-flex items-center gap-2"
        >
          <Plus className="h-4 w-4" />
          <span>Nova Organização</span>
        </Button>
      </div>

      {/* Filters & Search */}
      <Card className="bg-brand-surface border-brand-border">
        <CardContent className="p-4 flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-brand-muted" />
            <input
              type="text"
              placeholder="Buscar por nome, slug ou domínio..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-4 py-2 text-sm bg-brand-surface border border-brand-border rounded-[3px] text-brand-foreground placeholder:text-brand-muted focus:border-brand-primary focus:outline-none focus:ring-1 focus:ring-brand-primary"
            />
          </div>

          <div className="w-full sm:w-44">
            <select
              value={selectedStatus}
              onChange={(e) => setSelectedStatus(e.target.value as any)}
              className="w-full py-2 px-3 text-sm bg-brand-surface border border-brand-border rounded-[3px] text-brand-foreground focus:border-brand-primary focus:outline-none focus:ring-1 focus:ring-brand-primary"
            >
              <option value="all">Todos os Status</option>
              <option value="ACTIVE">🟢 Ativos</option>
              <option value="INACTIVE">🟡 Inativos / Desativados</option>
              <option value="SUSPENDED">🔴 Suspensos</option>
            </select>
          </div>

          <div className="w-full sm:w-44">
            <select
              value={selectedPlan}
              onChange={(e) => setSelectedPlan(e.target.value as any)}
              className="w-full py-2 px-3 text-sm bg-brand-surface border border-brand-border rounded-[3px] text-brand-foreground focus:border-brand-primary focus:outline-none focus:ring-1 focus:ring-brand-primary"
            >
              <option value="all">Todos os Planos</option>
              <option value="ESSENTIAL">Gratuito</option>
              <option value="PRO">PRO</option>
              <option value="ENTERPRISE">Enterprise</option>
            </select>
          </div>
        </CardContent>
      </Card>

      {/* Tenants Table */}
      <Card className="bg-brand-surface border-brand-border overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-brand-surface-highlight/60 text-xs uppercase font-semibold text-brand-muted border-b border-brand-border">
              <tr>
                <th className="px-6 py-3.5">Organização / Slug</th>
                <th className="px-6 py-3.5">Status</th>
                <th className="px-6 py-3.5">Plano</th>
                <th className="px-6 py-3.5">Domínio</th>
                <th className="px-6 py-3.5">Métricas de Uso</th>
                <th className="px-6 py-3.5">Criado em</th>
                <th className="px-6 py-3.5 text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-brand-border">
              {isLoading ? (
                <tr>
                  <td colSpan={7} className="px-6 py-8 text-center text-brand-muted">
                    Carregando organizações...
                  </td>
                </tr>
              ) : tenants.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-6 py-12 text-center text-brand-muted">
                    <Building2 className="h-10 w-10 mx-auto text-brand-muted mb-2 opacity-40" />
                    <p className="font-semibold text-brand-foreground">Nenhuma organização encontrada</p>
                    <p className="text-xs mt-1">Clique em &quot;Nova Organização&quot; para provisionar o primeiro workspace.</p>
                  </td>
                </tr>
              ) : (
                tenants.map((t: any) => {
                  const status = t.status ?? 'ACTIVE';
                  const isInactive = status === 'INACTIVE';
                  const isSuspended = status === 'SUSPENDED';

                  return (
                    <tr
                      key={t.id}
                      className={`hover:bg-brand-surface-highlight/30 transition-colors ${
                        isInactive ? 'opacity-70 bg-brand-surface-highlight/10' : ''
                      }`}
                    >
                      <td className="px-6 py-4">
                        <div className="flex items-center gap-3">
                          <div
                            className={`h-8 w-8 rounded-[3px] flex items-center justify-center font-mono font-bold text-xs ${
                              isInactive
                                ? 'bg-brand-surface-muted text-brand-muted border border-brand-border'
                                : 'bg-brand-primary/10 text-brand-primary border border-brand-primary/20'
                            }`}
                          >
                            {t.name.slice(0, 2).toUpperCase()}
                          </div>
                          <div>
                            <div className="font-semibold text-brand-foreground flex items-center gap-2">
                              <span>{t.name}</span>
                              {isInactive && (
                                <Badge variant="warning" className="text-[10px] px-1.5 py-0">
                                  Desativado
                                </Badge>
                              )}
                            </div>
                            <div className="text-xs text-brand-muted font-mono">/{t.slug}</div>
                          </div>
                        </div>
                      </td>

                      <td className="px-6 py-4">
                        {status === 'ACTIVE' && (
                          <Badge variant="success" className="gap-1.5">
                            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                            Ativo
                          </Badge>
                        )}
                        {status === 'INACTIVE' && (
                          <Badge variant="warning" className="gap-1.5">
                            <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
                            Inativo
                          </Badge>
                        )}
                        {status === 'SUSPENDED' && (
                          <Badge variant="destructive" className="gap-1.5">
                            <span className="h-1.5 w-1.5 rounded-full bg-red-500" />
                            Suspenso
                          </Badge>
                        )}
                      </td>

                      <td className="px-6 py-4">
                        <Badge
                          variant={
                            t.plan === 'ENTERPRISE'
                              ? 'indigo'
                              : t.plan === 'PRO'
                              ? 'cyan'
                              : 'secondary'
                          }
                        >
                          {t.plan}
                        </Badge>
                      </td>

                      <td className="px-6 py-4 text-xs text-brand-muted font-mono">
                        {t.domain || '-'}
                      </td>

                      <td className="px-6 py-4">
                        <div className="flex items-center gap-3 text-xs text-brand-muted">
                          <span className="flex items-center gap-1">
                            <Users className="h-3.5 w-3.5" />
                            <strong>{t._count?.users ?? 0}</strong> usuários
                          </span>
                          <span className="flex items-center gap-1">
                            <Layers className="h-3.5 w-3.5" />
                            <strong>{t._count?.leads ?? 0}</strong> leads
                          </span>
                        </div>
                      </td>

                      <td className="px-6 py-4 text-xs text-brand-muted">
                        {new Date(t.createdAt).toLocaleDateString('pt-BR')}
                      </td>

                      <td className="px-6 py-4 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => setManageTenantId(t.id)}
                            className="inline-flex items-center gap-1 text-xs h-8 px-2.5"
                            title="Gerenciar organização, usuários e configurações"
                          >
                            <Settings2 className="h-3.5 w-3.5 text-brand-muted" />
                            <span>Gerenciar</span>
                          </Button>

                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => handleImpersonate(t)}
                            className="inline-flex items-center gap-1 text-xs h-8 px-2.5 text-brand-primary"
                            title="Acessar workspace deste cliente"
                          >
                            <Eye className="h-3.5 w-3.5" />
                            <span>Entrar</span>
                          </Button>

                          {/* Soft Delete / Restore Toggle */}
                          {isInactive ? (
                            <button
                              onClick={() => restoreMutation.mutate({ tenantId: t.id })}
                              disabled={restoreMutation.isPending}
                              className="p-1.5 text-emerald-600 hover:text-emerald-700 dark:text-emerald-400 rounded-md transition-colors"
                              title="Reativar organização (Soft Restore)"
                            >
                              <RotateCcw className="h-4 w-4" />
                            </button>
                          ) : (
                            <button
                              onClick={() => setTenantToDeactivate(t)}
                              className="p-1.5 text-brand-muted hover:text-amber-600 rounded-md transition-colors"
                              title="Desativar organização (Soft Delete)"
                            >
                              <PowerOff className="h-4 w-4" />
                            </button>
                          )}

                          {/* Hard Delete */}
                          <button
                            onClick={() => setTenantToDelete(t)}
                            className="p-1.5 text-brand-muted hover:text-red-600 rounded-md transition-colors"
                            title="Excluir permanentemente (Hard Delete)"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Provisioning Modal */}
      <TenantProvisionDialog
        isOpen={isProvisionOpen}
        onClose={() => setIsProvisionOpen(false)}
        onSubmit={(payload) => provisionMutation.mutate(payload)}
        isSubmitting={provisionMutation.isPending}
      />

      {/* Credentials Summary Modal */}
      <TenantCredentialsDialog
        isOpen={Boolean(createdCredentials)}
        onClose={() => setCreatedCredentials(null)}
        data={createdCredentials}
        onImpersonate={() => {
          if (createdCredentials) {
            router.push('/forge');
          }
        }}
      />

      {/* Manage Tenant Dialog */}
      <TenantManageDialog
        isOpen={Boolean(manageTenantId)}
        onClose={() => setManageTenantId(null)}
        tenantId={manageTenantId}
        onImpersonate={handleImpersonate}
      />

      {/* Soft Delete / Deactivation Modal */}
      {tenantToDeactivate && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-brand-surface border border-brand-border rounded-xl shadow-2xl w-full max-w-md p-6 space-y-4">
            <div className="flex items-center gap-3 text-amber-500">
              <PowerOff className="h-6 w-6" />
              <h3 className="text-lg font-bold text-brand-foreground">Desativar Organização?</h3>
            </div>
            <p className="text-sm text-brand-muted">
              Tem certeza que deseja desativar a organização <strong>{tenantToDeactivate.name}</strong>?
            </p>
            <div className="bg-amber-500/10 border border-amber-500/20 rounded-lg p-3 text-xs text-amber-600 dark:text-amber-400">
              <strong>Efeito:</strong> O login e acesso dos usuários serão temporariamente suspensos, mas <strong>nenhum dado será perdido</strong>. Você pode reativar a qualquer momento.
            </div>
            <div className="flex justify-end gap-3 pt-2">
              <Button variant="outline" onClick={() => setTenantToDeactivate(null)}>
                Cancelar
              </Button>
              <Button
                variant="outline"
                className="bg-amber-600 text-white hover:bg-amber-700 border-amber-600"
                onClick={() => softDeleteMutation.mutate({ tenantId: tenantToDeactivate.id })}
                disabled={softDeleteMutation.isPending}
              >
                {softDeleteMutation.isPending ? 'Desativando...' : 'Confirmar Desativação'}
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Hard Delete Confirmation Modal */}
      {tenantToDelete && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-brand-surface border border-brand-border rounded-xl shadow-2xl w-full max-w-md p-6 space-y-4">
            <div className="flex items-center gap-3 text-red-500">
              <AlertTriangle className="h-6 w-6" />
              <h3 className="text-lg font-bold text-brand-foreground">Exclusão Permanente (Hard Delete)</h3>
            </div>
            <p className="text-sm text-brand-muted">
              Tem certeza que deseja excluir permanentemente a organização <strong>{tenantToDelete.name}</strong>?
            </p>
            <div className="bg-red-500/10 border border-red-500/20 rounded-lg p-3 text-xs text-red-600 dark:text-red-400 space-y-1">
              <p className="font-bold">⚠️ Atenção: Esta ação é irreversível!</p>
              <p>Todos os registros vinculados (usuários, leads, negócios, tarefas, automações e agentes) serão permanentemente destruídos.</p>
            </div>
            <div className="flex justify-end gap-3 pt-2">
              <Button variant="outline" onClick={() => setTenantToDelete(null)}>
                Cancelar
              </Button>
              <Button
                variant="destructive"
                onClick={() => deleteMutation.mutate({ tenantId: tenantToDelete.id })}
                disabled={deleteMutation.isPending}
              >
                {deleteMutation.isPending ? 'Excluindo...' : 'Excluir Definitivamente'}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
