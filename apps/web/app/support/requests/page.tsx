'use client';

import { FormEvent, useCallback, useEffect, useState } from 'react';
import { useSession } from 'next-auth/react';
import { AlertCircle, RefreshCw, RotateCcw } from 'lucide-react';
import { Button, Card, CardContent, CardDescription, CardHeader, CardTitle, Textarea } from '@flowforge/ui';
import { ProtectedRoute } from '@/components/auth/protected-route';
import { getApiBaseUrl } from '@/lib/env';

type CustomerSupportCase = {
  protocol: string; subject: string; category: string; status: string; createdAt: string; updatedAt: string;
  messages: Array<{ authorName: string; body: string; createdAt: string }>;
};

export default function MySupportRequestsPage() {
  const { data: session, status: sessionStatus } = useSession();
  const [cases, setCases] = useState<CustomerSupportCase[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!session?.accessToken) return;
    setLoading(true);
    setError(null);
    try {
      const response = await fetch(`${getApiBaseUrl()}/support/cases/mine`, { headers: { Authorization: `Bearer ${session.accessToken}` } });
      const payload = await response.json().catch(() => []);
      if (!response.ok) throw new Error(typeof payload.message === 'string' ? payload.message : 'Não foi possível carregar suas solicitações.');
      setCases(payload as CustomerSupportCase[]);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Não foi possível carregar suas solicitações.');
    } finally {
      setLoading(false);
    }
  }, [session?.accessToken]);

  useEffect(() => { void load(); }, [load]);

  async function reopen(event: FormEvent<HTMLFormElement>, protocol: string) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(protocol);
    setError(null);
    try {
      const response = await fetch(`${getApiBaseUrl()}/support/cases/${encodeURIComponent(protocol)}/reopen`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${session?.accessToken}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ body: form.get('body') }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(typeof payload.message === 'string' ? payload.message : 'Não foi possível reabrir a solicitação.');
      event.currentTarget.reset();
      await load();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Não foi possível reabrir a solicitação.');
    } finally {
      setBusy(null);
    }
  }

  if (sessionStatus === 'loading') return <div className="p-8">Carregando sessão…</div>;

  return (
    <ProtectedRoute>
      <main className="mx-auto max-w-4xl space-y-6 p-6">
        <header className="flex flex-wrap items-start justify-between gap-3"><div><h1 className="text-3xl font-bold">Minhas solicitações</h1><p className="mt-1 text-muted-foreground">Acompanhe respostas e reabra um protocolo resolvido se o problema continuar.</p></div><Button variant="outline" onClick={() => void load()} disabled={loading}><RefreshCw className="mr-2 h-4 w-4" />Atualizar</Button></header>
        {error && <div role="alert" className="flex gap-2 rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive"><AlertCircle className="h-4 w-4 shrink-0" />{error}</div>}
        {loading ? <p role="status">Carregando solicitações…</p> : cases.length === 0 ? <Card><CardContent className="py-8 text-center text-muted-foreground">Você ainda não tem solicitações de suporte.</CardContent></Card> : <div className="space-y-4">{cases.map((item) => <Card key={item.protocol}>
          <CardHeader><CardTitle>{item.subject}</CardTitle><CardDescription>{item.protocol} · {item.category} · {item.status.replaceAll('_', ' ')} · atualizado {new Date(item.updatedAt).toLocaleString('pt-BR')}</CardDescription></CardHeader>
          <CardContent className="space-y-4"><section className="space-y-2" aria-label={`Mensagens ${item.protocol}`}>{item.messages.map((message, index) => <article key={`${message.createdAt}-${index}`} className="rounded-md border bg-muted/30 p-3 text-sm"><p className="mb-1 text-xs text-muted-foreground">{message.authorName} · {new Date(message.createdAt).toLocaleString('pt-BR')}</p><p className="whitespace-pre-wrap">{message.body}</p></article>)}</section>
            {(item.status === 'RESOLVED' || item.status === 'CLOSED') && <form onSubmit={(event) => void reopen(event, item.protocol)} className="space-y-2"><label className="block text-sm font-medium" htmlFor={`reopen-${item.protocol}`}>O problema continua?</label><Textarea id={`reopen-${item.protocol}`} name="body" required minLength={10} maxLength={8000} rows={3} placeholder="Conte o que ainda precisa de atenção." /><Button type="submit" variant="outline" size="sm" disabled={busy === item.protocol}><RotateCcw className="mr-2 h-4 w-4" />Reabrir solicitação</Button></form>}
          </CardContent>
        </Card>)}</div>}
      </main>
    </ProtectedRoute>
  );
}
