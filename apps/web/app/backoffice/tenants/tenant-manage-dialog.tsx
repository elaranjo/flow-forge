'use client';

import { useState, useEffect } from 'react';
import {
  X,
  Building2,
  Users,
  Settings,
  Shield,
  Key,
  Trash2,
  Plus,
  Copy,
  Check,
  Eye,
  EyeOff,
  RefreshCw,
  Clock,
  MessageSquare,
  Sparkles,
} from 'lucide-react';
import { Button, Tabs, TabsList, TabsTrigger } from '@flowforge/ui';
import { toast } from 'sonner';
import { trpc } from '@/lib/trpc';
import type { TenantPlan, TenantStatus, UserRole } from '@flowforge/types';

interface TenantManageDialogProps {
  isOpen: boolean;
  onClose: () => void;
  tenantId: string | null;
  onImpersonate: (tenant: { id: string; name: string }) => void;
}

function generateRandomPassword(length = 12): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#$%&*';
  let res = '';
  for (let i = 0; i < length; i++) {
    res += chars[Math.floor(Math.random() * chars.length)];
  }
  return res;
}

export function TenantManageDialog({
  isOpen,
  onClose,
  tenantId,
  onImpersonate,
}: TenantManageDialogProps) {
  const [activeTab, setActiveTab] = useState<'dados' | 'usuarios' | 'configuracoes'>('dados');

  // Tenant Details State
  const [tenantName, setTenantName] = useState('');
  const [tenantSlug, setTenantSlug] = useState('');
  const [tenantPlan, setTenantPlan] = useState<TenantPlan>('PRO');
  const [tenantStatus, setTenantStatus] = useState<TenantStatus>('ACTIVE');
  const [tenantDomain, setTenantDomain] = useState('');
  const [tenantLanguage, setTenantLanguage] = useState<'pt' | 'en' | 'es'>('pt');

  // New User Modal State
  const [isAddUserOpen, setIsAddUserOpen] = useState(false);
  const [newUserName, setNewUserName] = useState('');
  const [newUserEmail, setNewUserEmail] = useState('');
  const [newUserRole, setNewUserRole] = useState<UserRole>('MEMBER');
  const [newUserPasswordMode, setNewUserPasswordMode] = useState<'random' | 'manual'>('random');
  const [newUserPassword, setNewUserPassword] = useState('');
  const [newUserGeneratedPassword, setNewUserGeneratedPassword] = useState(() => generateRandomPassword());

  // Password Reset State
  const [userToResetPassword, setUserToResetPassword] = useState<{ id: string; name?: string; email: string } | null>(null);
  const [resetPasswordMode, setResetPasswordMode] = useState<'random' | 'manual'>('random');
  const [resetManualPassword, setResetManualPassword] = useState('');
  const [resetGeneratedPassword, setResetGeneratedPassword] = useState(() => generateRandomPassword());

  // Settings State
  const [settingsVoiceTone, setSettingsVoiceTone] = useState<'friendly' | 'professional' | 'enthusiastic' | 'formal'>('friendly');
  const [settingsWelcomeMessage, setSettingsWelcomeMessage] = useState('');
  const [settingsIntegrations, setSettingsIntegrations] = useState({
    crm: true,
    whatsapp: false,
    email: true,
    support: false,
    slack: false,
  });

  // Queries
  const { data: tenantData, isLoading: isLoadingTenant, refetch: refetchTenant } = trpc.admin.tenants.get.useQuery(
    { tenantId: tenantId! },
    { enabled: Boolean(isOpen && tenantId) }
  );

  const { data: usersData, isLoading: isLoadingUsers, refetch: refetchUsers } = (trpc.admin.tenants.listUsers as any).useQuery(
    { tenantId: tenantId! },
    { enabled: Boolean(isOpen && tenantId && activeTab === 'usuarios') }
  );

  const { data: settingsData, isLoading: isLoadingSettings, refetch: refetchSettings } = (trpc.admin.tenants.getSettings as any).useQuery(
    { tenantId: tenantId! },
    { enabled: Boolean(isOpen && tenantId && activeTab === 'configuracoes') }
  );

  // Mutations
  const updateTenantMutation = (trpc.admin.tenants.update as any).useMutation({
    onSuccess: () => {
      toast.success('Dados da organização atualizados!');
      refetchTenant();
    },
    onError: (err: any) => toast.error(err.message || 'Erro ao atualizar dados'),
  });

  const createUserMutation = (trpc.admin.tenants.createUser as any).useMutation({
    onSuccess: (res: any) => {
      toast.success(`Usuário ${res.user.email} criado com sucesso! Senha: ${res.initialPassword}`);
      refetchUsers();
      setIsAddUserOpen(false);
      setNewUserName('');
      setNewUserEmail('');
      setNewUserPassword('');
    },
    onError: (err: any) => toast.error(err.message || 'Erro ao criar usuário'),
  });

  const updateUserMutation = (trpc.admin.tenants.updateUser as any).useMutation({
    onSuccess: () => {
      toast.success('Papel do usuário atualizado!');
      refetchUsers();
    },
    onError: (err: any) => toast.error(err.message || 'Erro ao atualizar usuário'),
  });

  const resetPasswordMutation = (trpc.admin.tenants.resetUserPassword as any).useMutation({
    onSuccess: (res: any) => {
      toast.success(`Senha redefinida com sucesso! Nova senha: ${res.tempPassword}`);
      setUserToResetPassword(null);
    },
    onError: (err: any) => toast.error(err.message || 'Erro ao redefinir senha'),
  });

  const deleteUserMutation = (trpc.admin.tenants.deleteUser as any).useMutation({
    onSuccess: () => {
      toast.success('Usuário removido da organização!');
      refetchUsers();
    },
    onError: (err: any) => toast.error(err.message || 'Erro ao remover usuário'),
  });

  const updateSettingsMutation = (trpc.admin.tenants.updateSettings as any).useMutation({
    onSuccess: () => {
      toast.success('Configurações operacionais salvas!');
      refetchSettings();
    },
    onError: (err: any) => toast.error(err.message || 'Erro ao salvar configurações'),
  });

  // Sync state on query load
  useEffect(() => {
    if (tenantData) {
      setTenantName(tenantData.name);
      setTenantSlug(tenantData.slug);
      setTenantPlan(tenantData.plan as TenantPlan);
      setTenantStatus(((tenantData as any).status as TenantStatus) ?? 'ACTIVE');
      setTenantDomain(tenantData.domain ?? '');
      setTenantLanguage((tenantData.language as any) ?? 'pt');
    }
  }, [tenantData]);

  useEffect(() => {
    if (settingsData) {
      setSettingsVoiceTone(settingsData.voiceTone ?? 'friendly');
      setSettingsWelcomeMessage(settingsData.welcomeMessage ?? '');
      setSettingsIntegrations(settingsData.enabledIntegrations ?? {
        crm: true,
        whatsapp: false,
        email: true,
        support: false,
        slack: false,
      });
    }
  }, [settingsData]);

  if (!isOpen || !tenantId) return null;

  const handleSaveTenantDetails = (e: React.FormEvent) => {
    e.preventDefault();
    updateTenantMutation.mutate({
      tenantId,
      data: {
        name: tenantName,
        slug: tenantSlug,
        plan: tenantPlan,
        status: tenantStatus,
        domain: tenantDomain || null,
        language: tenantLanguage,
      },
    });
  };

  const handleCreateUser = (e: React.FormEvent) => {
    e.preventDefault();
    if (newUserPasswordMode === 'manual' && newUserPassword && newUserPassword.length < 12) {
      toast.error('A senha deve ter pelo menos 12 caracteres.');
      return;
    }
    const finalPassword = newUserPasswordMode === 'random' ? newUserGeneratedPassword : newUserPassword;
    createUserMutation.mutate({
      tenantId,
      name: newUserName,
      email: newUserEmail,
      role: newUserRole,
      password: finalPassword || undefined,
      sendInviteEmail: true,
    });
  };

  const handleResetPassword = () => {
    if (!userToResetPassword) return;
    if (resetPasswordMode === 'manual' && resetManualPassword && resetManualPassword.length < 12) {
      toast.error('A nova senha deve ter pelo menos 12 caracteres.');
      return;
    }
    const finalPassword = resetPasswordMode === 'random' ? resetGeneratedPassword : resetManualPassword;
    resetPasswordMutation.mutate({
      tenantId,
      userId: userToResetPassword.id,
      newPassword: finalPassword || undefined,
      sendEmail: true,
    });
  };

  const handleSaveSettings = (e: React.FormEvent) => {
    e.preventDefault();
    updateSettingsMutation.mutate({
      tenantId,
      settings: {
        name: tenantName,
        primaryColor: '#3b82f6',
        secondaryColor: '#60a5fa',
        brandName: tenantName,
        voiceTone: settingsVoiceTone,
        defaultLanguage: tenantLanguage,
        timezone: 'America/Sao_Paulo',
        enabledIntegrations: settingsIntegrations,
        escalationRules: [],
        welcomeMessage: settingsWelcomeMessage,
        awayMessage: '',
        businessHours: [],
      },
    });
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-brand-surface border border-brand-border rounded-xl shadow-2xl w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between p-6 border-b border-brand-border bg-brand-surface flex-shrink-0">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-[3px] bg-brand-primary/10 text-brand-primary flex items-center justify-center font-bold text-sm">
              {tenantName.slice(0, 2).toUpperCase() || 'FF'}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-lg font-bold text-brand-foreground">{tenantName}</h2>
                <span className="text-xs font-mono bg-brand-surface-highlight px-2 py-0.5 rounded border border-brand-border text-brand-muted">
                  /{tenantSlug}
                </span>
              </div>
              <p className="text-xs text-brand-muted">
                Gestão centralizada de dados, usuários e configurações da organização.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant="outline"
              onClick={() => onImpersonate({ id: tenantId, name: tenantName })}
              className="text-xs inline-flex items-center gap-1.5 text-brand-primary"
            >
              <Eye className="h-3.5 w-3.5" />
              <span>Acessar Workspace</span>
            </Button>
            <button
              onClick={onClose}
              className="text-brand-muted hover:text-brand-foreground transition-colors p-1 rounded-md"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="px-6 border-b border-brand-border flex-shrink-0">
          <Tabs value={activeTab} onValueChange={(val) => setActiveTab(val as any)}>
            <TabsList variant="line">
              <TabsTrigger value="dados">
                <Building2 className="h-4 w-4" />
                <span>Dados da Organização</span>
              </TabsTrigger>
              <TabsTrigger value="usuarios">
                <Users className="h-4 w-4" />
                <span>Usuários & Acessos</span>
              </TabsTrigger>
              <TabsTrigger value="configuracoes">
                <Settings className="h-4 w-4" />
                <span>Configurações & IA</span>
              </TabsTrigger>
            </TabsList>
          </Tabs>
        </div>

        {/* Content Scroll Area */}
        <div className="flex-1 overflow-y-auto p-6">
          {/* TAB 1: DADOS DO TENANT */}
          {activeTab === 'dados' && (
            <form onSubmit={handleSaveTenantDetails} className="space-y-4 max-w-xl">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-brand-foreground mb-1.5">
                    Nome da Empresa
                  </label>
                  <input
                    type="text"
                    value={tenantName}
                    onChange={(e) => setTenantName(e.target.value)}
                    className="w-full rounded-[3px] border border-brand-border bg-brand-surface px-3 py-2 text-sm text-brand-foreground focus:border-brand-primary focus:outline-none focus:ring-1 focus:ring-brand-primary"
                    required
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-brand-foreground mb-1.5">
                    Slug / Identificador
                  </label>
                  <input
                    type="text"
                    value={tenantSlug}
                    onChange={(e) => setTenantSlug(e.target.value)}
                    className="w-full rounded-[3px] border border-brand-border bg-brand-surface px-3 py-2 text-sm text-brand-foreground focus:border-brand-primary focus:outline-none focus:ring-1 focus:ring-brand-primary"
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-brand-foreground mb-1.5">
                    Plano de Assinatura
                  </label>
                  <select
                    value={tenantPlan}
                    onChange={(e) => setTenantPlan(e.target.value as TenantPlan)}
                    className="w-full rounded-[3px] border border-brand-border bg-brand-surface px-3 py-2 text-sm text-brand-foreground focus:border-brand-primary focus:outline-none focus:ring-1 focus:ring-brand-primary"
                  >
                    <option value="ESSENTIAL">Gratuito (CRM não incluído)</option>
                    <option value="PRO">PRO (CRM + Workflows + Agentes)</option>
                    <option value="ENTERPRISE">Enterprise (Ilimitado + Whitelabel)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-brand-foreground mb-1.5">
                    Domínio Customizado
                  </label>
                  <input
                    type="text"
                    placeholder="crm.cliente.com.br"
                    value={tenantDomain}
                    onChange={(e) => setTenantDomain(e.target.value)}
                    className="w-full rounded-[3px] border border-brand-border bg-brand-surface px-3 py-2 text-sm text-brand-foreground focus:border-brand-primary focus:outline-none focus:ring-1 focus:ring-brand-primary"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-brand-foreground mb-1.5">
                    Status da Organização
                  </label>
                  <select
                    value={tenantStatus}
                    onChange={(e) => setTenantStatus(e.target.value as TenantStatus)}
                    className="w-full rounded-[3px] border border-brand-border bg-brand-surface px-3 py-2 text-sm text-brand-foreground focus:border-brand-primary focus:outline-none focus:ring-1 focus:ring-brand-primary"
                  >
                    <option value="ACTIVE">🟢 Ativo (Operação Normal)</option>
                    <option value="INACTIVE">🟡 Inativo / Desativado</option>
                    <option value="SUSPENDED">🔴 Suspenso (Bloqueado)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-brand-foreground mb-1.5">
                    Idioma Padrão
                  </label>
                  <select
                    value={tenantLanguage}
                    onChange={(e) => setTenantLanguage(e.target.value as any)}
                    className="w-full rounded-[3px] border border-brand-border bg-brand-surface px-3 py-2 text-sm text-brand-foreground focus:border-brand-primary focus:outline-none focus:ring-1 focus:ring-brand-primary"
                  >
                    <option value="pt">Português (Brasil)</option>
                    <option value="en">English (US)</option>
                    <option value="es">Español</option>
                  </select>
                </div>
              </div>

              <div className="pt-4 border-t border-brand-border flex justify-end">
                <Button type="submit" disabled={updateTenantMutation.isPending}>
                  {updateTenantMutation.isPending ? 'Salvando...' : 'Salvar Alterações'}
                </Button>
              </div>
            </form>
          )}

          {/* TAB 2: USUARIOS DO TENANT */}
          {activeTab === 'usuarios' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold text-brand-foreground">Membros da Organização</h3>
                  <p className="text-xs text-brand-muted">
                    Controle de contas, permissões e redefinição de senhas para este tenant.
                  </p>
                </div>
                <Button
                  size="sm"
                  onClick={() => setIsAddUserOpen(true)}
                  className="inline-flex items-center gap-1.5 text-xs"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Novo Usuário</span>
                </Button>
              </div>

              {/* Users Table */}
              <div className="border border-brand-border rounded-[3px] overflow-hidden">
                <table className="w-full text-left text-xs">
                  <thead className="bg-brand-surface-highlight/60 uppercase font-semibold text-brand-muted border-b border-brand-border">
                    <tr>
                      <th className="px-4 py-3">Nome / E-mail</th>
                      <th className="px-4 py-3">Cargo (Role)</th>
                      <th className="px-4 py-3">Último Acesso</th>
                      <th className="px-4 py-3 text-right">Ações</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-brand-border">
                    {isLoadingUsers ? (
                      <tr>
                        <td colSpan={4} className="px-4 py-6 text-center text-brand-muted">
                          Carregando membros...
                        </td>
                      </tr>
                    ) : (usersData ?? []).length === 0 ? (
                      <tr>
                        <td colSpan={4} className="px-4 py-6 text-center text-brand-muted">
                          Nenhum usuário cadastrado neste workspace.
                        </td>
                      </tr>
                    ) : (
                      (usersData ?? []).map((u: any) => (
                        <tr key={u.id} className="hover:bg-brand-surface-highlight/30">
                          <td className="px-4 py-3">
                            <div className="font-semibold text-brand-foreground">{u.name || 'Sem nome'}</div>
                            <div className="text-brand-muted font-mono">{u.email}</div>
                          </td>
                          <td className="px-4 py-3">
                            <select
                              value={u.role}
                              onChange={(e) =>
                                updateUserMutation.mutate({
                                  tenantId,
                                  userId: u.id,
                                  data: { role: e.target.value as any },
                                })
                              }
                              className="text-xs bg-brand-surface border border-brand-border rounded px-2 py-1 text-brand-foreground"
                            >
                              <option value="ADMIN">ADMIN</option>
                              <option value="MANAGER">MANAGER</option>
                              <option value="MEMBER">MEMBER</option>
                              <option value="VIEWER">VIEWER</option>
                            </select>
                          </td>
                          <td className="px-4 py-3 text-brand-muted">
                            {u.lastLoginAt ? new Date(u.lastLoginAt).toLocaleDateString('pt-BR') : 'Nunca acessou'}
                          </td>
                          <td className="px-4 py-3 text-right">
                            <div className="flex items-center justify-end gap-1">
                              <button
                                onClick={() => {
                                  setUserToResetPassword(u);
                                  setResetGeneratedPassword(generateRandomPassword());
                                }}
                                className="p-1.5 text-brand-muted hover:text-amber-500 rounded transition-colors"
                                title="Redefinir Senha"
                              >
                                <Key className="h-4 w-4" />
                              </button>
                              <button
                                onClick={() => {
                                  if (confirm(`Remover usuário ${u.email} desta organização?`)) {
                                    deleteUserMutation.mutate({ tenantId, userId: u.id });
                                  }
                                }}
                                className="p-1.5 text-brand-muted hover:text-red-500 rounded transition-colors"
                                title="Excluir Usuário"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 3: CONFIGURACOES & IA */}
          {activeTab === 'configuracoes' && (
            <form onSubmit={handleSaveSettings} className="space-y-6 max-w-xl">
              <div className="space-y-3">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-brand-primary flex items-center gap-1.5">
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>Comportamento dos Agentes de IA</span>
                </h4>
                <div>
                  <label className="block text-xs font-semibold text-brand-foreground mb-1.5">
                    Tom de Voz Principal
                  </label>
                  <select
                    value={settingsVoiceTone}
                    onChange={(e) => setSettingsVoiceTone(e.target.value as any)}
                    className="w-full rounded-[3px] border border-brand-border bg-brand-surface px-3 py-2 text-sm text-brand-foreground focus:border-brand-primary focus:outline-none focus:ring-1 focus:ring-brand-primary"
                  >
                    <option value="friendly">Amigável e Empático</option>
                    <option value="professional">Profissional e Direto</option>
                    <option value="enthusiastic">Entusiasmado e Comercial</option>
                    <option value="formal">Formal e Corporativo</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-brand-foreground mb-1.5">
                    Mensagem de Boas-Vindas Padrão
                  </label>
                  <textarea
                    rows={3}
                    placeholder="Olá! Como posso ajudar você hoje?"
                    value={settingsWelcomeMessage}
                    onChange={(e) => setSettingsWelcomeMessage(e.target.value)}
                    className="w-full rounded-[3px] border border-brand-border bg-brand-surface px-3 py-2 text-sm text-brand-foreground focus:border-brand-primary focus:outline-none focus:ring-1 focus:ring-brand-primary"
                  />
                </div>
              </div>

              <div className="space-y-3 pt-4 border-t border-brand-border">
                <h4 className="text-xs font-semibold uppercase tracking-wider text-brand-primary flex items-center gap-1.5">
                  <MessageSquare className="h-3.5 w-3.5" />
                  <span>Canais & Integrações Habilitadas</span>
                </h4>
                <div className="grid grid-cols-2 gap-3 text-xs">
                  {Object.entries(settingsIntegrations).map(([key, val]) => (
                    <label key={key} className="flex items-center gap-2 cursor-pointer text-brand-foreground">
                      <input
                        type="checkbox"
                        checked={val}
                        onChange={(e) =>
                          setSettingsIntegrations((prev) => ({ ...prev, [key]: e.target.checked }))
                        }
                        className="rounded border-brand-border text-brand-primary focus:ring-brand-primary"
                      />
                      <span className="capitalize">{key}</span>
                    </label>
                  ))}
                </div>
              </div>

              <div className="pt-4 border-t border-brand-border flex justify-end">
                <Button type="submit" disabled={updateSettingsMutation.isPending}>
                  {updateSettingsMutation.isPending ? 'Salvando...' : 'Salvar Configurações'}
                </Button>
              </div>
            </form>
          )}
        </div>

        {/* Modal: Add New User to Tenant */}
        {isAddUserOpen && (
          <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="bg-brand-surface border border-brand-border rounded-xl shadow-2xl w-full max-w-md p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-bold text-brand-foreground">Novo Usuário no Workspace</h3>
                <button onClick={() => setIsAddUserOpen(false)} className="text-brand-muted hover:text-brand-foreground">
                  <X className="h-4 w-4" />
                </button>
              </div>

              <form onSubmit={handleCreateUser} className="space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-brand-foreground mb-1">Nome Completo</label>
                  <input
                    type="text"
                    required
                    value={newUserName}
                    onChange={(e) => setNewUserName(e.target.value)}
                    placeholder="Ex: Ana Souza"
                    className="w-full rounded border border-brand-border bg-brand-surface px-3 py-1.5 text-xs text-brand-foreground"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-brand-foreground mb-1">E-mail de Acesso</label>
                  <input
                    type="email"
                    required
                    value={newUserEmail}
                    onChange={(e) => setNewUserEmail(e.target.value)}
                    placeholder="ana@empresa.com"
                    className="w-full rounded border border-brand-border bg-brand-surface px-3 py-1.5 text-xs text-brand-foreground"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-brand-foreground mb-1">Papel / Função</label>
                  <select
                    value={newUserRole}
                    onChange={(e) => setNewUserRole(e.target.value as UserRole)}
                    className="w-full rounded border border-brand-border bg-brand-surface px-3 py-1.5 text-xs text-brand-foreground"
                  >
                    <option value="ADMIN">ADMIN (Acesso total ao workspace)</option>
                    <option value="MANAGER">MANAGER (Gerente de vendas)</option>
                    <option value="MEMBER">MEMBER (Membro operacional)</option>
                    <option value="VIEWER">VIEWER (Apenas leitura)</option>
                  </select>
                </div>

                <div className="p-3 bg-brand-surface-highlight/30 rounded border border-brand-border space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-brand-foreground">Senha Inicial</span>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => setNewUserPasswordMode('random')}
                        className={`px-2 py-0.5 rounded text-[11px] font-medium ${
                          newUserPasswordMode === 'random' ? 'bg-brand-primary text-white' : 'text-brand-muted'
                        }`}
                      >
                        Aleatória
                      </button>
                      <button
                        type="button"
                        onClick={() => setNewUserPasswordMode('manual')}
                        className={`px-2 py-0.5 rounded text-[11px] font-medium ${
                          newUserPasswordMode === 'manual' ? 'bg-brand-primary text-white' : 'text-brand-muted'
                        }`}
                      >
                        Manual
                      </button>
                    </div>
                  </div>

                  {newUserPasswordMode === 'random' ? (
                    <div className="flex items-center gap-2">
                      <div className="flex-1 font-mono text-xs bg-brand-surface p-2 rounded border border-brand-border text-emerald-500 font-bold">
                        {newUserGeneratedPassword}
                      </div>
                      <button
                        type="button"
                        onClick={() => setNewUserGeneratedPassword(generateRandomPassword())}
                        className="p-2 border border-brand-border rounded hover:bg-brand-surface"
                      >
                        <RefreshCw className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ) : (
                    <input
                      type="password"
                      placeholder="Mínimo 12 caracteres"
                      value={newUserPassword}
                      onChange={(e) => setNewUserPassword(e.target.value)}
                      className="w-full rounded border border-brand-border bg-brand-surface px-3 py-1.5 text-xs font-mono text-brand-foreground"
                    />
                  )}
                </div>

                <div className="flex justify-end gap-2 pt-2">
                  <Button type="button" variant="outline" size="sm" onClick={() => setIsAddUserOpen(false)}>
                    Cancelar
                  </Button>
                  <Button type="submit" size="sm" disabled={createUserMutation.isPending}>
                    {createUserMutation.isPending ? 'Criando...' : 'Adicionar Membro'}
                  </Button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Modal: Reset Password */}
        {userToResetPassword && (
          <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
            <div className="bg-brand-surface border border-brand-border rounded-xl shadow-2xl w-full max-w-md p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-bold text-brand-foreground">Redefinir Senha do Usuário</h3>
                <button onClick={() => setUserToResetPassword(null)} className="text-brand-muted hover:text-brand-foreground">
                  <X className="h-4 w-4" />
                </button>
              </div>
              <p className="text-xs text-brand-muted">
                Redefinindo acesso para <strong>{userToResetPassword.email}</strong>.
              </p>

              <div className="space-y-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-brand-foreground">Modo de Senha</span>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setResetPasswordMode('random')}
                      className={`px-2 py-0.5 rounded text-[11px] font-medium ${
                        resetPasswordMode === 'random' ? 'bg-brand-primary text-white' : 'text-brand-muted'
                      }`}
                    >
                      Aleatória
                    </button>
                    <button
                      type="button"
                      onClick={() => setResetPasswordMode('manual')}
                      className={`px-2 py-0.5 rounded text-[11px] font-medium ${
                        resetPasswordMode === 'manual' ? 'bg-brand-primary text-white' : 'text-brand-muted'
                      }`}
                    >
                      Manual
                    </button>
                  </div>
                </div>

                {resetPasswordMode === 'random' ? (
                  <div className="flex items-center gap-2">
                    <div className="flex-1 font-mono text-xs bg-brand-surface p-2 rounded border border-brand-border text-emerald-500 font-bold">
                      {resetGeneratedPassword}
                    </div>
                    <button
                      type="button"
                      onClick={() => setResetGeneratedPassword(generateRandomPassword())}
                      className="p-2 border border-brand-border rounded hover:bg-brand-surface"
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ) : (
                  <input
                    type="password"
                    placeholder="Digite a nova senha (mínimo 12 caracteres)"
                    value={resetManualPassword}
                    onChange={(e) => setResetManualPassword(e.target.value)}
                    className="w-full rounded border border-brand-border bg-brand-surface px-3 py-1.5 text-xs font-mono text-brand-foreground"
                  />
                )}

                <div className="flex justify-end gap-2 pt-2">
                  <Button type="button" variant="outline" size="sm" onClick={() => setUserToResetPassword(null)}>
                    Cancelar
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    onClick={handleResetPassword}
                    disabled={resetPasswordMutation.isPending}
                  >
                    {resetPasswordMutation.isPending ? 'Redefinindo...' : 'Confirmar Nova Senha'}
                  </Button>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
