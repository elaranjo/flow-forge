'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ProtectedRoute } from '@/components/auth/protected-route';
import { trpc } from '@/lib/trpc';
import { Button, Card, CardContent, CardDescription, CardHeader, CardTitle, useToast } from '@flowforge/ui';

export default function LeadAssignmentSettingsPage() {
  const { toast } = useToast();
  const utils = trpc.useUtils();
  const policy = trpc.leads.assignmentPolicy.useQuery();
  const [enabledOverride, setEnabledOverride] = useState<boolean | null>(null);
  const [eligibleUserIdsOverride, setEligibleUserIdsOverride] = useState<string[] | null>(null);
  const enabled = enabledOverride ?? policy.data?.enabled ?? false;
  const eligibleUserIds = eligibleUserIdsOverride ?? policy.data?.eligibleUsers.filter((user) => user.selected).map((user) => user.id) ?? [];

  const save = trpc.leads.saveAssignmentPolicy.useMutation({
    onSuccess: async () => {
      await utils.leads.assignmentPolicy.invalidate();
      toast({ title: 'Rodízio salvo', description: 'Novos leads sem responsável seguirão esta política.' });
    },
    onError: (error) => toast({ title: 'Não foi possível salvar', description: error.message, variant: 'error' }),
  });

  const toggle = (id: string) => setEligibleUserIdsOverride((current) => {
    const selected = current ?? policy.data?.eligibleUsers.filter((user) => user.selected).map((user) => user.id) ?? [];
    return selected.includes(id) ? selected.filter((item) => item !== id) : [...selected, id];
  });

  return (
    <ProtectedRoute>
      <main className="mx-auto max-w-3xl space-y-6 p-6">
        <div>
          <Link className="text-sm text-brand-muted hover:underline" href="/crm/leads">← Leads</Link>
          <h1 className="mt-2 text-2xl font-semibold">Atribuição automática de leads</h1>
          <p className="text-sm text-brand-muted">Distribua novos leads sem responsável em rodízio entre usuários elegíveis do tenant.</p>
        </div>
        <Card>
          <CardHeader>
            <CardTitle>Política de rodízio</CardTitle>
            <CardDescription>Responsáveis já definidos são preservados. Leads sem responsável elegível continuam na fila de revisão.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            {policy.isLoading ? <p>Carregando usuários…</p> : (
              <>
                <label className="flex items-center gap-3 text-sm font-medium">
                  <input aria-label="Habilitar atribuição automática" type="checkbox" checked={enabled} onChange={(event) => setEnabledOverride(event.target.checked)} />
                  Habilitar para novos leads criados e importados
                </label>
                <div className="space-y-2">
                  <h2 className="text-sm font-semibold">Usuários elegíveis</h2>
                  {policy.data?.eligibleUsers.length ? policy.data.eligibleUsers.map((user) => (
                    <label key={user.id} className="flex items-center gap-3 rounded-md border p-3 text-sm">
                      <input type="checkbox" checked={eligibleUserIds.includes(user.id)} onChange={() => toggle(user.id)} />
                      <span className="flex-1">{user.name || user.email}</span>
                      <span className="text-xs text-brand-muted">{user.role}</span>
                    </label>
                  )) : <p className="text-sm text-brand-muted">Não há usuários elegíveis neste tenant.</p>}
                </div>
                <div className="rounded-md bg-muted p-3 text-sm" role="status">
                  {policy.data?.unassignedLeadCount ?? 0} leads sem responsável aguardam revisão.
                </div>
                <Button disabled={save.isPending || (enabled && eligibleUserIds.length === 0)} onClick={() => save.mutate({ enabled, eligibleUserIds })}>
                  {save.isPending ? 'Salvando…' : 'Salvar política'}
                </Button>
              </>
            )}
          </CardContent>
        </Card>
      </main>
    </ProtectedRoute>
  );
}
