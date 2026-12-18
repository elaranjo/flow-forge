'use client';

import { Card, CardHeader, CardTitle, CardDescription, CardContent, Badge } from '@flowforge/ui';
import { Shield, Users, Lock, KeyRound, AlertTriangle } from 'lucide-react';
import { trpc } from '@/lib/trpc';
import { usePermissions } from '@/hooks/use-permissions';

export default function BackofficeAdminUsersPage() {
  const { isRoot } = usePermissions();

  const { data: users, isLoading } = trpc.users.list.useQuery(
    undefined,
    { enabled: isRoot }
  );

  const rootUsers = (users as any[])?.filter((u) => u.role === 'ROOT') ?? [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-brand-foreground">
          Administradores da Plataforma
        </h1>
        <p className="text-sm text-brand-muted mt-1">
          Usuários com privilégio ROOT e permissões globais de controle sobre a infraestrutura.
        </p>
      </div>

      <Card className="bg-brand-surface border-brand-border">
        <CardHeader>
          <CardTitle className="text-base font-semibold flex items-center gap-2">
            <Shield className="h-4 w-4 text-brand-secondary" />
            <span>Contas Root Autorizadas</span>
          </CardTitle>
          <CardDescription>
            Esses usuários possuem acesso irrestrito ao Backoffice, banco de dados e impersonation.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="divide-y divide-brand-border">
            {isLoading ? (
              <div className="py-8 text-center text-sm text-brand-muted">Carregando administradores...</div>
            ) : rootUsers.length === 0 ? (
              <div className="py-8 text-center text-sm text-brand-muted">
                Nenhuma conta ROOT adicional cadastrada.
              </div>
            ) : (
              rootUsers.map((u) => (
                <div key={u.id} className="py-3 flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="h-8 w-8 rounded-[3px] bg-brand-secondary/15 border border-brand-secondary/30 text-brand-secondary font-mono font-bold text-xs flex items-center justify-center">
                      ROOT
                    </div>
                    <div>
                      <div className="font-semibold text-sm text-brand-foreground">{u.name || u.email}</div>
                      <div className="text-xs text-brand-muted font-mono">{u.email}</div>
                    </div>
                  </div>

                  <Badge variant="indigo">
                    Super Admin
                  </Badge>
                </div>
              ))
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
