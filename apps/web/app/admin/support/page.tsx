'use client';

import { FormEvent, useCallback, useEffect, useState } from 'react';
import { useSession } from 'next-auth/react';
import { AlertCircle, RefreshCw, Send } from 'lucide-react';
import { Button, Card, CardContent, CardDescription, CardHeader, CardTitle, Textarea } from '@flowforge/ui';
import { ProtectedRoute } from '@/components/auth/protected-route';
import { getApiBaseUrl } from '@/lib/env';

type SupportMessage = { authorName: string; body: string; internalOnly: boolean; createdAt: string };
type SupportNotification = { kind: string; status: string; attempts: number; nextAttemptAt: string | null; lastErrorCode: string | null; createdAt: string; sentAt: string | null };
type SupportCase = {
  protocol: string; tenantId: string | null; requesterName: string; requesterEmail: string; subject: string;
  category: string; status: string; assigneeUserId: string | null; createdAt: string; updatedAt: string;
  messages: SupportMessage[]; notifications: SupportNotification[];
};
type Operator = { id: string; name: string | null; email: string };

const statuses = ['OPEN', 'IN_PROGRESS', 'WAITING_CUSTOMER', 'RESOLVED', 'CLOSED'] as const;

export default function AdminSupportPage() {
  const { data: session, status: sessionStatus } = useSession();
  const [cases, setCases] = useState<SupportCase[]>([]);
  const [operators, setOperators] = useState<Operator[]>([]);
  const [filter, setFilter] = useState('OPEN');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const request = useCallback(async (path: string, init?: RequestInit) => {
    if (!session?.accessToken) throw new Error('Sua sessão expirou. Entre novamente.');
    const response = await fetch(`${getApiBaseUrl()}${path}`, {
      ...init,
      headers: { Authorization: `Bearer ${session.accessToken}`, ...(init?.headers ?? {}) },
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(typeof payload.message === 'string' ? payload.message : 'Não foi possível concluir a operação.');
    return payload;
  }, [session?.accessToken]);

  const load = useCallback(async () => {
    if (!session?.accessToken) return;
    setLoading(true);
    setError(null);
    try {
      const query = filter === 'ALL' ? '' : `?status=${encodeURIComponent(filter)}`;
      const [caseRows, operatorRows] = await Promise.all([
        request(`/support/internal/cases${query}`),
        request('/support/internal/operators'),
      ]);
      setCases(caseRows as SupportCase[]);
      setOperators(operatorRows as Operator[]);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Não foi possível carregar a fila de suporte.');
    } finally {
      setLoading(false);
    }
  }, [filter, request, session?.accessToken]);

  useEffect(() => { void load(); }, [load]);

  async function updateCase(protocol: string, values: { status?: string; assigneeUserId?: string | null }) {
    setBusy(protocol);
    setError(null);
    try {
      await request(`/support/internal/cases/${encodeURIComponent(protocol)}`, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(values),
      });
      await load();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Não foi possível atualizar a solicitação.');
    } finally {
      setBusy(null);
    }
  }

  async function reply(event: FormEvent<HTMLFormElement>, protocol: string) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(protocol);
    setError(null);
    try {
      await request(`/support/internal/cases/${encodeURIComponent(protocol)}/messages`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ body: form.get('body') }),
      });
      event.currentTarget.reset();
      await load();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Não foi possível enviar a resposta.');
    } finally {
      setBusy(null);
    }
  }

  async function retryNotifications(protocol: string) {
    setBusy(protocol);
    setError(null);
    try {
      await request(`/support/internal/cases/${encodeURIComponent(protocol)}/notifications/retry`, { method: 'POST' });
      await load();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Não foi possível reenfileirar as notificações.');
    } finally {
      setBusy(null);
    }
  }

  const isRoot = session?.user?.role === 'ROOT';
  if (sessionStatus === 'loading') return <div className="p-8">Carregando sessão…</div>;
  if (sessionStatus !== 'authenticated' || !isRoot) {
    return <ProtectedRoute><main className="mx-auto max-w-3xl p-8"><h1 className="text-2xl font-semibold">Acesso restrito</h1><p className="mt-2 text-muted-foreground">A fila de suporte está disponível somente para operadores ROOT.</p></main></ProtectedRoute>;
  }

  return (
    <ProtectedRoute>
      <main className="mx-auto max-w-5xl space-y-6 p-6">
        <header className="flex flex-wrap items-start justify-between gap-3">
          <div><h1 className="text-3xl font-bold">Fila de suporte</h1><p className="mt-1 text-muted-foreground">Acompanhe protocolos, atribuições e estado de entrega das notificações.</p></div>
          <Button variant="outline" onClick={() => void load()} disabled={loading}><RefreshCw className="mr-2 h-4 w-4" />Atualizar fila</Button>
        </header>
        {error && <div role="alert" className="flex gap-2 rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm text-destructive"><AlertCircle className="h-4 w-4 shrink-0" />{error}</div>}
        <div className="flex items-center gap-3"><label htmlFor="support-status" className="text-sm font-medium">Estado</label><select id="support-status" value={filter} onChange={(event) => setFilter(event.target.value)} className="h-10 rounded-md border bg-background px-3"><option value="ALL">Todos</option>{statuses.map((value) => <option key={value} value={value}>{value.replaceAll('_', ' ')}</option>)}</select></div>
        {loading ? <p role="status">Carregando solicitações…</p> : cases.length === 0 ? <Card><CardContent className="py-8 text-center text-muted-foreground">Nenhuma solicitação nesta fila.</CardContent></Card> : (
          <div className="space-y-4">{cases.map((item) => {
            const failed = item.notifications.some((notification) => ['FAILED', 'BLOCKED'].includes(notification.status));
            return <Card key={item.protocol}>
              <CardHeader>
                <div className="flex flex-wrap items-start justify-between gap-3"><div><CardTitle>{item.subject}</CardTitle><CardDescription className="mt-1">{item.protocol} · {item.category} · {new Date(item.createdAt).toLocaleString('pt-BR')}</CardDescription><p className="mt-2 text-sm">{item.requesterName} · {item.requesterEmail} · tenant {item.tenantId ?? 'público'}</p></div><span className="rounded-full bg-muted px-3 py-1 text-xs font-medium">{item.status.replaceAll('_', ' ')}</span></div>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex flex-wrap gap-3"><label className="space-y-1 text-sm"><span className="block font-medium">Estado</span><select aria-label={`Estado ${item.protocol}`} value={item.status} disabled={busy === item.protocol} onChange={(event) => void updateCase(item.protocol, { status: event.target.value })} className="h-9 rounded-md border bg-background px-2">{statuses.map((value) => <option key={value} value={value}>{value.replaceAll('_', ' ')}</option>)}</select></label><label className="space-y-1 text-sm"><span className="block font-medium">Responsável</span><select aria-label={`Responsável ${item.protocol}`} value={item.assigneeUserId ?? ''} disabled={busy === item.protocol} onChange={(event) => void updateCase(item.protocol, { assigneeUserId: event.target.value || null })} className="h-9 min-w-56 rounded-md border bg-background px-2"><option value="">Sem responsável</option>{operators.map((operator) => <option key={operator.id} value={operator.id}>{operator.name || operator.email}</option>)}</select></label></div>
                <section className="space-y-2" aria-label={`Histórico ${item.protocol}`}><h2 className="font-semibold">Histórico</h2>{item.messages.map((message, index) => <article key={`${message.createdAt}-${index}`} className={`rounded-md border p-3 text-sm ${message.internalOnly ? 'border-amber-500/40 bg-amber-500/5' : 'bg-muted/30'}`}><p className="mb-1 text-xs text-muted-foreground">{message.authorName} · {new Date(message.createdAt).toLocaleString('pt-BR')}{message.internalOnly ? ' · interno' : ''}</p><p className="whitespace-pre-wrap">{message.body}</p></article>)}</section>
                <section className="space-y-2"><h2 className="font-semibold">Notificações</h2>{item.notifications.length === 0 ? <p className="text-sm text-muted-foreground">Nenhuma notificação registrada.</p> : item.notifications.map((notification, index) => <p key={`${notification.createdAt}-${index}`} className="text-sm">{notification.kind.replaceAll('_', ' ')}: <strong>{notification.status}</strong> · tentativas {notification.attempts}{notification.lastErrorCode ? ` · ${notification.lastErrorCode}` : ''}{notification.nextAttemptAt ? ` · próxima tentativa ${new Date(notification.nextAttemptAt).toLocaleString('pt-BR')}` : ''}</p>)}{failed && <Button variant="outline" size="sm" onClick={() => void retryNotifications(item.protocol)} disabled={busy === item.protocol}>Reenfileirar falhas</Button>}</section>
                {item.status !== 'CLOSED' && <form onSubmit={(event) => void reply(event, item.protocol)} className="space-y-2"><label className="block text-sm font-medium" htmlFor={`reply-${item.protocol}`}>Responder ao cliente</label><Textarea id={`reply-${item.protocol}`} name="body" required minLength={10} maxLength={8000} rows={3} placeholder="Escreva uma resposta que será registrada e enviada por e-mail." /><Button size="sm" type="submit" disabled={busy === item.protocol}><Send className="mr-2 h-4 w-4" />Enviar resposta</Button></form>}
              </CardContent>
            </Card>;
          })}</div>
        )}
      </main>
    </ProtectedRoute>
  );
}
