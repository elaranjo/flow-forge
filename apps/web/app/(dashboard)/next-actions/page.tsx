'use client';

import { trpc } from '@/lib/trpc';
import { Button, Card, CardContent, CardDescription, CardHeader, CardTitle, useToast } from '@flowforge/ui';
import { ProtectedRoute } from '@/components/auth/protected-route';
import Link from 'next/link';
import { useInboxRealtime } from '@flowforge/ui/src/hooks/useInboxRealtime';

export default function NextActionsPage() {
  const { toast } = useToast();
  const utils = trpc.useUtils();
  const { data: actions = [], isLoading, error } = trpc.inbox.nextActions.useQuery({ limit: 100 }, { refetchInterval: 30_000 });
  const { data: tenantData } = trpc.tenant.getTenant.useQuery();
  const tenantId = tenantData?.tenant?.id ?? '';
  const { data: assignees = [] } = trpc.inbox.listAssignees.useQuery();
  const { data: assignmentGroups = [] } = trpc.inbox.listAssignmentGroups.useQuery();
  const update = trpc.inbox.updateNextAction.useMutation({
    onSuccess: () => utils.inbox.nextActions.invalidate(),
    onError: (cause) => toast({ title: 'Não foi possível atualizar a ação', description: cause.message, variant: 'error' }),
  });
  useInboxRealtime(tenantId, (event) => {
    if (['conversation.status', 'message.created', 'nextAction.updated'].includes(event?.eventType)) void utils.inbox.nextActions.invalidate();
  });

  const priorityReason = (reason: unknown) => {
    if (!reason || typeof reason !== 'object') return 'Prioridade padrão';
    const details = reason as Record<string, unknown>;
    const labels: string[] = [];
    if (details.reason === 'human_handoff') labels.push('handoff humano');
    if (details.reason === 'email_reply_received') labels.push('resposta recebida');
    if (details.reason === 'sequence_send_failed') labels.push('falha de sequência');
    if (details.reason === 'task_priority') labels.push(`tarefa ${String(details.urgency || '').toLowerCase()}`);
    if (details.due === 'overdue' || details.overdue === true) labels.push('prazo vencido');
    if (typeof details.agingDays === 'number' && details.agingDays > 0) labels.push(`${details.agingDays} dias na fila`);
    return labels.length ? labels.join(' · ') : 'Prioridade padrão';
  };

  return (
    <ProtectedRoute>
      <main className="mx-auto max-w-5xl space-y-6 p-6">
        <header>
          <h1 className="text-2xl font-semibold">Fila diária</h1>
          <p className="text-sm text-brand-muted">Conversas encaminhadas e próximos retornos atribuídos a você.</p>
        </header>
        {isLoading ? <p className="text-sm text-brand-muted">Carregando ações…</p> : error ? <p className="text-sm text-red-600">{error.message}</p> : actions.length === 0 ? <p className="text-sm text-brand-muted">Você não tem ações pendentes.</p> : (
          <div className="space-y-3">
            {actions.map((action) => (
              <Card key={action.id}>
                <CardHeader className="pb-2">
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <CardTitle className="text-base">{action.title}</CardTitle>
                      <CardDescription>{action.description || priorityReason(action.priorityReason)} · {priorityReason(action.priorityReason)}</CardDescription>
                    </div>
                    <span className="rounded-full bg-brand-info/10 px-2 py-1 text-xs">Prioridade {action.priority}</span>
                  </div>
                </CardHeader>
                <CardContent className="flex flex-wrap items-center justify-between gap-3">
                  <div className="text-sm text-brand-muted">
                    <span>Responsável: {action.assignee?.name || action.assignedGroup?.name || 'Sem responsável'}</span>
                    {action.conversation && <Link className="underline" href={`/inbox?conversationId=${encodeURIComponent(action.conversation.id)}`}>Conversa {action.conversation.customerNumber || action.conversation.id}</Link>}
                    {action.lead && <Link className="underline" href={`/crm/leads/${action.lead.id}`}>Lead: {action.lead.name}</Link>}
                    {action.deal && <span>Negócio: {action.deal.title}</span>}
                    {action.thread && <span>E-mail: {action.thread.subject || 'sem assunto'}</span>}
                    {action.dueAt && <span className="ml-2">Prazo: {new Date(action.dueAt).toLocaleString()}</span>}
                  </div>
                  <div className="flex gap-2">
                    <select aria-label="Encaminhar ação" className="h-9 rounded-md border border-brand-border bg-brand-surface px-2 text-xs" value={action.assigneeId || ''} disabled={update.isPending} onChange={(event) => event.target.value && update.mutate({ actionId: action.id, operation: 'assign', assigneeId: event.target.value })}>
                      <option value="">Atribuir a…</option>{assignees.map((user) => <option key={user.id} value={user.id}>{user.name || user.email}</option>)}
                    </select>
                    {action.sourceType !== 'TASK' && <select aria-label="Encaminhar ação para equipe" className="h-9 rounded-md border border-brand-border bg-brand-surface px-2 text-xs" value={action.assignedGroupId || ''} disabled={update.isPending} onChange={(event) => event.target.value && update.mutate({ actionId: action.id, operation: 'assign', groupId: event.target.value })}>
                      <option value="">Atribuir a uma equipe…</option>{assignmentGroups.map((group) => <option key={group.id} value={group.id}>{group.name}</option>)}
                    </select>}
                    <Button variant="outline" size="sm" disabled={update.isPending} onClick={() => update.mutate({ actionId: action.id, operation: 'snooze', dueAt: new Date(Date.now() + 60 * 60 * 1000) })}>Adiar 1 hora</Button>
                    <Button size="sm" disabled={update.isPending} onClick={() => update.mutate({ actionId: action.id, operation: 'complete' })}>Concluir</Button>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </main>
    </ProtectedRoute>
  );
}
