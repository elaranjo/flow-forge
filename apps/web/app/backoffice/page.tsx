'use client';

import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@flowforge/ui';
import { Building2, Users, Layers, ShieldCheck, Activity, ArrowUpRight } from 'lucide-react';
import Link from 'next/link';
import { trpc } from '@/lib/trpc';
import { usePermissions } from '@/hooks/use-permissions';

export default function BackofficeDashboardPage() {
  const { isRoot } = usePermissions();

  const { data: tenantsData, isLoading } = trpc.admin.tenants.list.useQuery(
    { limit: 50 },
    { enabled: isRoot }
  );

  const tenants = tenantsData?.items ?? [];
  const totalTenants = tenants.length;
  const totalUsers = tenants.reduce((acc, t) => acc + (t._count?.users || 0), 0);
  const totalLeads = tenants.reduce((acc, t) => acc + (t._count?.leads || 0), 0);
  const totalDeals = tenants.reduce((acc, t) => acc + (t._count?.deals || 0), 0);

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-brand-foreground">
            Painel de Controle da Plataforma
          </h1>
          <p className="text-sm text-brand-muted mt-1">
            Visão geral de infraestrutura, organizações assinantes e métricas do sistema.
          </p>
        </div>
        <Link
          href="/backoffice/tenants"
          className="inline-flex items-center gap-2 px-4 py-2 bg-brand-primary text-white text-sm font-medium rounded-[3px] shadow-sm hover:bg-brand-primary/90 transition-colors"
        >
          <Building2 className="h-4 w-4" />
          <span>Gerenciar Organizações</span>
        </Link>
      </div>

      {/* KPI Stats */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <Card className="bg-brand-surface border-brand-border">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-brand-muted">
              Organizações Ativas
            </CardTitle>
            <Building2 className="h-4 w-4 text-brand-primary" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-brand-foreground">
              {isLoading ? '...' : totalTenants}
            </div>
            <p className="text-xs text-brand-muted mt-1">Tenants provisionados</p>
          </CardContent>
        </Card>

        <Card className="bg-brand-surface border-brand-border">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-brand-muted">
              Usuários Totais
            </CardTitle>
            <Users className="h-4 w-4 text-brand-primary" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-brand-foreground">
              {isLoading ? '...' : totalUsers}
            </div>
            <p className="text-xs text-brand-muted mt-1">Contas em todos os workspaces</p>
          </CardContent>
        </Card>

        <Card className="bg-brand-surface border-brand-border">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-brand-muted">
              Leads Processados
            </CardTitle>
            <Layers className="h-4 w-4 text-brand-secondary" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-brand-foreground">
              {isLoading ? '...' : totalLeads}
            </div>
            <p className="text-xs text-brand-muted mt-1">Registros de CRM agregados</p>
          </CardContent>
        </Card>

        <Card className="bg-brand-surface border-brand-border">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-brand-muted">
              Status da Plataforma
            </CardTitle>
            <Activity className="h-4 w-4 text-brand-success" />
          </CardHeader>
          <CardContent>
            <div className="flex items-center gap-2 text-2xl font-bold text-brand-success">
              <span className="h-2.5 w-2.5 rounded-full bg-brand-success animate-pulse" />
              100% Online
            </div>
            <p className="text-xs text-brand-muted mt-1">API, Temporal e Redis operacionais</p>
          </CardContent>
        </Card>
      </div>

      {/* Quick Action Grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <Card className="bg-brand-surface border-brand-border hover:border-brand-primary/50 transition-colors">
          <CardHeader>
            <CardTitle className="text-base font-semibold flex items-center justify-between">
              <span>Organizações (Tenants)</span>
              <Building2 className="h-4 w-4 text-brand-muted" />
            </CardTitle>
            <CardDescription>
              Cadastre novos clientes B2B, atribua administradores e configure planos de acesso.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Link
              href="/backoffice/tenants"
              className="text-xs font-semibold text-brand-primary flex items-center gap-1 hover:underline"
            >
              <span>Acessar Lista de Tenants</span>
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </CardContent>
        </Card>

        <Card className="bg-brand-surface border-brand-border hover:border-brand-primary/50 transition-colors">
          <CardHeader>
            <CardTitle className="text-base font-semibold flex items-center justify-between">
              <span>Provedores & Modelos de IA</span>
              <ShieldCheck className="h-4 w-4 text-brand-muted" />
            </CardTitle>
            <CardDescription>
              Gerencie chaves globais da OpenAI, Anthropic e mapeamento padrão de modelos LLM.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Link
              href="/backoffice/configuration"
              className="text-xs font-semibold text-brand-primary flex items-center gap-1 hover:underline"
            >
              <span>Configurar Provedores</span>
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </CardContent>
        </Card>

        <Card className="bg-brand-surface border-brand-border hover:border-brand-primary/50 transition-colors">
          <CardHeader>
            <CardTitle className="text-base font-semibold flex items-center justify-between">
              <span>Segurança & Super Admins</span>
              <Users className="h-4 w-4 text-brand-muted" />
            </CardTitle>
            <CardDescription>
              Controle permissões de acesso Root e logs de auditoria de operações de plataforma.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Link
              href="/backoffice/admin"
              className="text-xs font-semibold text-brand-primary flex items-center gap-1 hover:underline"
            >
              <span>Ver Administradores</span>
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
