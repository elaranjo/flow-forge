'use client';

import { useState } from 'react';
import { Button, Card, CardContent, CardDescription, CardHeader, CardTitle, Input, Textarea, useToast } from '@flowforge/ui';
import { ProtectedRoute } from '@/components/auth/protected-route';
import { trpc } from '@/lib/trpc';

type Provider = 'GMAIL' | 'MICROSOFT_365' | 'META_WHATSAPP' | 'TWILIO_WHATSAPP';
type Environment = 'DEVELOPMENT' | 'STAGING' | 'PRODUCTION';
type FormState = {
  accepted: boolean;
  acceptanceVersion: string;
  evidenceReference: string;
  authorizedScopes: string;
  configurationVerified: boolean;
  connectionVerified: boolean;
  blockedReason: string;
};

const providers: Array<{ id: Provider; label: string }> = [
  { id: 'GMAIL', label: 'Gmail' },
  { id: 'MICROSOFT_365', label: 'Microsoft 365' },
  { id: 'META_WHATSAPP', label: 'WhatsApp da Meta' },
  { id: 'TWILIO_WHATSAPP', label: 'WhatsApp da Twilio' },
];

const emptyForm: FormState = { accepted: false, acceptanceVersion: '', evidenceReference: '', authorizedScopes: '', configurationVerified: false, connectionVerified: false, blockedReason: '' };
function formFromRow(row?: { accepted: boolean; acceptanceVersion: string | null; evidenceReference: string | null; authorizedScopes: string[]; configurationVerifiedAt: Date | null; connectionVerifiedAt: Date | null; blockedReason: string | null }): FormState {
  if (!row) return { ...emptyForm };
  return {
    accepted: row.accepted,
    acceptanceVersion: row.acceptanceVersion ?? '',
    evidenceReference: row.evidenceReference ?? '',
    authorizedScopes: row.authorizedScopes.join('\n'),
    configurationVerified: Boolean(row.configurationVerifiedAt),
    connectionVerified: Boolean(row.connectionVerifiedAt),
    blockedReason: row.blockedReason ?? '',
  };
}

export default function AdminProviderReadinessPage() {
  const { toast } = useToast();
  const utils = trpc.useUtils();
  const [environment, setEnvironment] = useState<Environment>('STAGING');
  const [forms, setForms] = useState<Partial<Record<Provider, FormState>>>({});
  const { data = [], isLoading } = trpc.platformAdmin.listProviderReadiness.useQuery();
  const save = trpc.platformAdmin.setProviderReadiness.useMutation({
    onSuccess: async () => {
      await utils.platformAdmin.listProviderReadiness.invalidate();
      toast({ title: 'Prontidão atualizada', description: 'As alterações foram registradas na trilha de auditoria.' });
    },
    onError: (error) => toast({ title: 'Não foi possível atualizar a prontidão', description: error.message, variant: 'error' }),
  });

  const setForm = (provider: Provider, patch: Partial<FormState>) => {
    const row = data.find((item) => item.provider === provider && item.environment === environment);
    const initial = formFromRow(row);
    setForms((current) => ({ ...current, [provider]: { ...initial, ...current[provider], ...patch } }));
  };
  const submit = (provider: Provider) => {
    const row = data.find((item) => item.provider === provider && item.environment === environment);
    const form = forms[provider] ?? formFromRow(row);
    save.mutate({
      provider,
      environment,
      accepted: form.accepted,
      acceptanceVersion: form.accepted ? form.acceptanceVersion.trim() : undefined,
      evidenceReference: form.accepted ? form.evidenceReference.trim() : undefined,
      authorizedScopes: form.accepted ? form.authorizedScopes.split('\n').map((scope) => scope.trim()).filter(Boolean) : undefined,
      configurationVerified: form.accepted ? form.configurationVerified : undefined,
      connectionVerified: form.accepted ? form.connectionVerified : undefined,
      blockedReason: form.accepted ? undefined : form.blockedReason.trim() || undefined,
    });
  };

  return (
    <ProtectedRoute>
      <main className="mx-auto max-w-4xl space-y-6 p-6">
        <header className="space-y-2">
          <h1 className="text-2xl font-semibold">Prontidão de provedores</h1>
          <p className="text-sm text-brand-muted">O aceite é separado por ambiente e provedor. Registre a evidência observável; mocks, credenciais existentes e testes locais não aprovam integração externa.</p>
        </header>
        <label className="block max-w-xs space-y-1 text-sm font-medium">Ambiente
          <select value={environment} onChange={(event) => { setForms({}); setEnvironment(event.target.value as Environment); }} className="w-full rounded-md border border-brand-border bg-background p-2">
            <option value="DEVELOPMENT">Desenvolvimento</option>
            <option value="STAGING">Staging</option>
            <option value="PRODUCTION">Produção</option>
          </select>
        </label>
        {providers.map(({ id, label }) => {
          const row = data.find((item) => item.provider === id && item.environment === environment);
          const form = forms[id] ?? formFromRow(row);
          return <Card key={id}>
            <CardHeader><CardTitle>{label}</CardTitle><CardDescription>{row?.accepted ? `Aceito na versão ${row.acceptanceVersion}; atualizado em ${new Date(row.updatedAt).toLocaleString()}.` : row?.blockedReason ?? 'Bloqueado até a conclusão de um aceite específico para este ambiente.'}</CardDescription></CardHeader>
            <CardContent className="space-y-4">
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.accepted} onChange={(event) => setForm(id, { accepted: event.target.checked })} />Aceite concluído para este provedor e ambiente</label>
              {form.accepted ? <>
                <label className="block space-y-1 text-sm">Versão do aceite<Input value={form.acceptanceVersion} maxLength={80} onChange={(event) => setForm(id, { acceptanceVersion: event.target.value })} placeholder="ex.: gmail-staging-2026-10-v1" /></label>
                <label className="block space-y-1 text-sm">Referência da evidência (link ou caminho interno)<Input value={form.evidenceReference} maxLength={500} onChange={(event) => setForm(id, { evidenceReference: event.target.value })} placeholder="ex.: docs/customer-readiness/provider-acceptance.md" /></label>
                <label className="block space-y-1 text-sm">Escopos autorizados ou permissões aprovadas<Textarea value={form.authorizedScopes} onChange={(event) => setForm(id, { authorizedScopes: event.target.value })} placeholder="Um escopo ou permissão por linha; não inclua tokens ou segredos." rows={3} /></label>
                <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.configurationVerified} onChange={(event) => setForm(id, { configurationVerified: event.target.checked })} />Configuração verificada</label>
                <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.connectionVerified} onChange={(event) => setForm(id, { connectionVerified: event.target.checked })} />Conexão autorizada e validada</label>
              </> : <label className="block space-y-1 text-sm">Motivo do bloqueio<Input value={form.blockedReason} maxLength={500} onChange={(event) => setForm(id, { blockedReason: event.target.value })} placeholder="ex.: aguardando conta sandbox e destinatário autorizado" /></label>}
              <Button disabled={isLoading || save.isPending || (form.accepted && (!form.acceptanceVersion.trim() || !form.evidenceReference.trim() || !form.authorizedScopes.trim() || !form.configurationVerified || !form.connectionVerified))} onClick={() => submit(id)}>{save.isPending ? 'Salvando…' : form.accepted ? 'Registrar aceite' : 'Manter bloqueado'}</Button>
            </CardContent>
          </Card>;
        })}
      </main>
    </ProtectedRoute>
  );
}
