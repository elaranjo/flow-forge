'use client';

import { trpc } from '@/lib/trpc';
import { Button, Card, CardContent, CardDescription, CardHeader, CardTitle, useToast } from '@flowforge/ui';
import { ProtectedRoute } from '@/components/auth/protected-route';
import { useSession } from 'next-auth/react';

type Settings = { emailSyncEnabled: boolean; emailSendingEnabled: boolean; salesSequencesEnabled: boolean; dailyQueueEnabled: boolean; companySalesInsightsEnabled: boolean; companySalesActionsEnabled: boolean };

const labels: Array<{ key: keyof Settings; title: string; description: string }> = [
  { key: 'emailSyncEnabled', title: 'Sincronização de e-mail', description: 'Permite importar novas mensagens do Gmail e Microsoft 365.' },
  { key: 'emailSendingEnabled', title: 'Envio pela caixa do vendedor', description: 'Permite enviar e-mails diretamente pela conta individual conectada.' },
  { key: 'salesSequencesEnabled', title: 'Sequências comerciais', description: 'Permite ativar cadências e incluir leads em execuções duráveis.' },
  { key: 'dailyQueueEnabled', title: 'Fila diária de ações', description: 'Mostra retornos, respostas e handoffs atribuídos aos vendedores.' },
  { key: 'companySalesInsightsEnabled', title: 'Análises comerciais por empresa', description: 'Gera resumos e riscos sustentados por evidências na ficha da empresa.' },
  { key: 'companySalesActionsEnabled', title: 'Aprovação de ações comerciais por IA', description: 'Permite que vendedores confirmem tarefas e e-mails revisados na ficha da empresa.' },
];

export default function SalesWorkflowSettingsPage() {
  const { toast } = useToast();
  const { data: session } = useSession();
  const utils = trpc.useUtils();
  const { data: settings, isLoading } = trpc.inbox.getSalesWorkflowSettings.useQuery();
  const update = trpc.inbox.updateSalesWorkflowSettings.useMutation({
    onSuccess: () => utils.inbox.getSalesWorkflowSettings.invalidate(),
    onError: (error) => toast({ title: 'Não foi possível alterar a liberação', description: error.message, variant: 'error' }),
  });
  const { data: providerStatus, isLoading: providersLoading } = trpc.inbox.getProviderActivations.useQuery();
  const updateProvider = trpc.inbox.updateProviderActivation.useMutation({
    onSuccess: () => utils.inbox.getProviderActivations.invalidate(),
    onError: (error) => toast({ title: 'Provedor não liberado', description: error.message, variant: 'error' }),
  });
  const current = settings ?? { emailSyncEnabled: false, emailSendingEnabled: false, salesSequencesEnabled: false, dailyQueueEnabled: false, companySalesInsightsEnabled: false, companySalesActionsEnabled: false };
  const canManageProviders = session?.user?.role === 'ROOT' || session?.user?.role === 'ADMIN';
  const providerLabels = {
    GMAIL: 'Gmail',
    MICROSOFT_365: 'Microsoft 365',
    META_WHATSAPP: 'WhatsApp da Meta',
    TWILIO_WHATSAPP: 'WhatsApp da Twilio',
  } as const;
  const setProviderCapability = (provider: keyof typeof providerLabels, capability: 'syncEnabled' | 'sendEnabled' | 'sequencesEnabled', enabled: boolean) => {
    const row = providerStatus?.providers.find((item) => item.provider === provider);
    const currentActivation = row?.readiness.accepted && row.activation.acceptanceVersion === row.readiness.acceptanceVersion
      ? row.activation
      : { syncEnabled: false, sendEnabled: false, sequencesEnabled: false };
    updateProvider.mutate({
      provider,
      syncEnabled: capability === 'syncEnabled' ? enabled : currentActivation.syncEnabled,
      sendEnabled: capability === 'sendEnabled' ? enabled : currentActivation.sendEnabled,
      sequencesEnabled: capability === 'sequencesEnabled' ? enabled : currentActivation.sequencesEnabled,
    });
  };

  const setFeature = (key: keyof Settings, enabled: boolean) => update.mutate({ ...current, [key]: enabled });

  return (
    <ProtectedRoute>
      <main className="mx-auto max-w-3xl space-y-6 p-6">
        <header><h1 className="text-2xl font-semibold">Liberação do fluxo comercial</h1><p className="text-sm text-brand-muted">Ative ou desligue cada recurso por tenant. Desligar preserva histórico e mensagens já confirmadas.</p></header>
        <Card><CardHeader><CardTitle>Recursos</CardTitle><CardDescription>Novas funcionalidades começam desligadas até um administrador ou gerente habilitá-las.</CardDescription></CardHeader>
          <CardContent className="space-y-4">
            {labels.map(({ key, title, description }) => <label key={key} className="flex cursor-pointer items-start justify-between gap-4 rounded-md border border-brand-border p-4">
              <span><span className="block font-medium">{title}</span><span className="text-sm text-brand-muted">{description}</span></span>
              <input aria-label={title} type="checkbox" checked={current[key]} disabled={isLoading || update.isPending} onChange={(event) => setFeature(key, event.target.checked)} className="mt-1 h-4 w-4 accent-brand-primary" />
            </label>)}
            <Button variant="outline" onClick={() => utils.inbox.getSalesWorkflowSettings.invalidate()}>Atualizar estado</Button>
          </CardContent>
        </Card>
        <Card>
          <CardHeader><CardTitle>Prontidão por provedor</CardTitle><CardDescription>Sincronização, envio e sequências só ficam efetivos após aceite documentado do provedor neste ambiente. A liberação também exige uma conexão ativa com os escopos necessários.</CardDescription></CardHeader>
          <CardContent className="space-y-4">
            <p className="text-sm text-brand-muted">Ambiente: {providerStatus?.environment ?? 'não configurado'}. O status efetivo combina o aceite global com as flags deste tenant.</p>
            {!canManageProviders && <p className="text-sm text-amber-700">Somente administradores do tenant podem alterar estas liberações.</p>}
            {(providerStatus?.providers ?? []).map((item) => {
              const provider = item.provider as keyof typeof providerLabels;
              const readiness = item.readiness;
              const accepted = readiness.accepted && Boolean(readiness.acceptanceVersion);
              const capabilities: Array<{ key: 'syncEnabled' | 'sendEnabled' | 'sequencesEnabled'; label: string; enabled: boolean; supported: boolean }> = [
                { key: 'syncEnabled', label: 'Sincronizar', enabled: item.effective.syncEnabled, supported: true },
                { key: 'sendEnabled', label: 'Enviar', enabled: item.effective.sendEnabled, supported: true },
                { key: 'sequencesEnabled', label: 'Sequências', enabled: item.effective.sequencesEnabled, supported: provider === 'GMAIL' || provider === 'MICROSOFT_365' },
              ];
              return <section key={item.provider} className="rounded-md border border-brand-border p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div><h2 className="font-medium">{providerLabels[provider]}</h2><p className="text-sm text-brand-muted">{accepted ? `Aceito · versão ${readiness.acceptanceVersion}` : readiness.blockedReason ?? 'Aguardando aceite neste ambiente'}</p></div>
                  <span className={`text-xs ${accepted ? 'text-green-700' : 'text-amber-700'}`}>{accepted ? 'Pronto' : 'Bloqueado'}</span>
                </div>
                <div className="mt-3 grid gap-2 sm:grid-cols-3">
                  {capabilities.map(({ key, label, enabled, supported }) => <label key={key} className="flex items-center justify-between gap-3 rounded border border-brand-border p-3 text-sm">
                    <span>{label}</span>
                    <input aria-label={`${providerLabels[provider]}: ${label}`} type="checkbox" checked={enabled} disabled={providersLoading || updateProvider.isPending || !canManageProviders || !accepted || !supported} onChange={(event) => setProviderCapability(provider, key, event.target.checked)} className="h-4 w-4 accent-brand-primary" />
                  </label>)}
                </div>
              </section>;
            })}
          </CardContent>
        </Card>
      </main>
    </ProtectedRoute>
  );
}
