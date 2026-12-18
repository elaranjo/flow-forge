'use client';

import { useState } from 'react';
import { trpc } from '@/lib/trpc';
import { Button, Card, CardContent, CardDescription, CardHeader, CardTitle, Input, Textarea, useToast } from '@flowforge/ui';
import { ProtectedRoute } from '@/components/auth/protected-route';

export default function SalesSequencesPage() {
  const { toast } = useToast();
  const utils = trpc.useUtils();
  const [name, setName] = useState('');
  const [triggerEvent, setTriggerEvent] = useState<'MANUAL' | 'LEAD_CREATED' | 'DEAL_CREATED'>('MANUAL');
  const [steps, setSteps] = useState([{ id: 'step-1', delayMinutes: 0, subject: '', body: '' }]);
  const [leadId, setLeadId] = useState('');
  const [mailboxId, setMailboxId] = useState('');
  const { data: sequences = [], isLoading } = trpc.salesSequences.list.useQuery();
  const { data: mailboxes = [] } = trpc.emailMailbox.list.useQuery();
  const { data: leads = [] } = trpc.leads.list.useQuery();
  const create = trpc.salesSequences.create.useMutation({ onSuccess: () => { utils.salesSequences.list.invalidate(); setName(''); setTriggerEvent('MANUAL'); setSteps([{ id: 'step-1', delayMinutes: 0, subject: '', body: '' }]); }, onError: (error) => toast({ title: 'Não foi possível criar a sequência', description: error.message, variant: 'error' }) });
  const status = trpc.salesSequences.setStatus.useMutation({ onSuccess: () => utils.salesSequences.list.invalidate(), onError: (error) => toast({ title: 'Não foi possível atualizar a sequência', description: error.message, variant: 'error' }) });
  const enroll = trpc.salesSequences.enroll.useMutation({ onSuccess: () => utils.salesSequences.list.invalidate(), onError: (error) => toast({ title: 'Não foi possível iniciar a sequência', description: error.message, variant: 'error' }) });
  const activeMailbox = mailboxId || mailboxes.find((mailbox) => mailbox.syncStatus === 'ACTIVE')?.id || '';

  return (
    <ProtectedRoute>
      <main className="mx-auto max-w-5xl space-y-6 p-6">
        <header><h1 className="text-2xl font-semibold">Sequências comerciais</h1><p className="text-sm text-brand-muted">Cadências de e-mail duráveis. Modelos novos começam em rascunho e só rodam após ativação e inclusão explícitas.</p></header>
        <Card>
          <CardHeader><CardTitle>Nova sequência</CardTitle><CardDescription>Configure a primeira etapa de e-mail. O atraso é durável e pode ser pausado.</CardDescription></CardHeader>
          <CardContent className="grid gap-3">
            <Input aria-label="Nome da sequência" placeholder="Nome" value={name} onChange={(event) => setName(event.target.value)} />
            <label className="grid gap-1 text-sm">Iniciar quando
              <select className="rounded-md border border-brand-border bg-brand-surface px-3 py-2" value={triggerEvent} onChange={(event) => setTriggerEvent(event.target.value as typeof triggerEvent)}>
                <option value="MANUAL">Somente inclusão manual</option>
                <option value="LEAD_CREATED">Um novo lead é criado</option>
                <option value="DEAL_CREATED">Um negócio é criado</option>
              </select>
            </label>
            {steps.map((step, index) => <div key={step.id} className="space-y-2 rounded-md border border-brand-border p-3">
              <div className="text-sm font-medium">Etapa {index + 1}</div>
              <label className="block text-xs text-brand-muted">Aguardar antes do envio (minutos)<Input aria-label={`Aguardar etapa ${index + 1}`} type="number" min="0" max="525600" value={step.delayMinutes} onChange={(event) => setSteps((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, delayMinutes: Math.max(0, Number(event.target.value) || 0) } : item))} /></label>
              <Input aria-label={`Assunto etapa ${index + 1}`} placeholder="Assunto" value={step.subject} onChange={(event) => setSteps((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, subject: event.target.value } : item))} />
              <Textarea aria-label={`Mensagem etapa ${index + 1}`} placeholder="Mensagem" value={step.body} onChange={(event) => setSteps((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, body: event.target.value } : item))} />
            </div>)}
            <Button variant="outline" onClick={() => setSteps((current) => [...current, { id: `step-${current.length + 1}`, delayMinutes: 1440, subject: '', body: '' }])} disabled={steps.length >= 20}>Adicionar etapa</Button>
            <Button disabled={!name.trim() || steps.some((step) => !step.subject.trim() || !step.body.trim()) || create.isPending} onClick={() => create.mutate({ name, triggerEvent, steps })}>Salvar como rascunho</Button>
          </CardContent>
        </Card>
        <div className="space-y-3">
          {isLoading ? <p className="text-sm text-brand-muted">Carregando sequências…</p> : sequences.map((sequence) => (
            <Card key={sequence.id}>
              <CardHeader className="pb-2"><div className="flex items-start justify-between gap-3"><div><CardTitle className="text-base">{sequence.name}</CardTitle><CardDescription>{sequence.description || `${sequence._count.executions} execuções · ${sequence.status}`} · Disparo: {({ MANUAL: 'manual', LEAD_CREATED: 'novo lead', DEAL_CREATED: 'novo negócio' } as Record<string, string>)[String((sequence.definition as Record<string, unknown>)?.trigger && ((sequence.definition as any).trigger.event))] || 'manual'}</CardDescription></div><span className="rounded-full bg-brand-info/10 px-2 py-1 text-xs">{sequence.status}</span></div></CardHeader>
              <CardContent className="space-y-3">
                <div className="flex flex-wrap gap-2">
                  {sequence.status !== 'ACTIVE' && sequence.status !== 'ARCHIVED' && <Button size="sm" onClick={() => status.mutate({ sequenceId: sequence.id, status: 'ACTIVE' })}>Ativar</Button>}
                  {sequence.status === 'ACTIVE' && <Button size="sm" variant="outline" onClick={() => status.mutate({ sequenceId: sequence.id, status: 'PAUSED' })}>Pausar</Button>}
                  {sequence.status === 'PAUSED' && <Button size="sm" onClick={() => status.mutate({ sequenceId: sequence.id, status: 'ACTIVE' })}>Retomar</Button>}
                  {sequence.status !== 'ARCHIVED' && <Button size="sm" variant="ghost" onClick={() => status.mutate({ sequenceId: sequence.id, status: 'ARCHIVED' })}>Arquivar</Button>}
                </div>
                {sequence.status === 'ACTIVE' && <div className="flex flex-wrap gap-2">
                  <select className="rounded-md border border-brand-border bg-brand-surface px-2 py-1 text-sm" aria-label="Selecionar lead" value={leadId} onChange={(event) => setLeadId(event.target.value)}><option value="">Selecione um lead</option>{leads.map((lead: any) => <option key={lead.id} value={lead.id}>{lead.name}</option>)}</select>
                  <select className="rounded-md border border-brand-border bg-brand-surface px-2 py-1 text-sm" aria-label="Selecionar caixa de e-mail" value={activeMailbox} onChange={(event) => setMailboxId(event.target.value)}><option value="">Selecione sua caixa</option>{mailboxes.filter((mailbox) => mailbox.syncStatus === 'ACTIVE').map((mailbox) => <option key={mailbox.id} value={mailbox.id}>{mailbox.email}</option>)}</select>
                  <Button size="sm" disabled={!leadId || !activeMailbox || enroll.isPending} onClick={() => enroll.mutate({ sequenceId: sequence.id, mailboxId: activeMailbox, leadId, idempotencyKey: crypto.randomUUID() })}>Incluir lead</Button>
                </div>}
                {sequence.executions.map((run) => <div key={run.id} className="text-xs text-brand-muted">{run.status} · {run.stopReason || (run.nextRunAt ? `próxima etapa ${new Date(run.nextRunAt).toLocaleString()}` : 'sem próxima etapa')}</div>)}
              </CardContent>
            </Card>
          ))}
        </div>
      </main>
    </ProtectedRoute>
  );
}
