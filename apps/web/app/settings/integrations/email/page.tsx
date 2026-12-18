'use client';

import { useEffect, useState } from 'react';
import { ProtectedRoute } from '@/components/auth/protected-route';
import { trpc } from '@/lib/trpc';
import { Button, Card, CardContent, CardDescription, CardHeader, CardTitle, Input, Textarea, useToast } from '@flowforge/ui';

type Provider = 'GOOGLE' | 'MICROSOFT' | 'LOCAL';

export default function EmailMailboxSettingsPage() {
  const [selectedMailboxId, setSelectedMailboxId] = useState<string | undefined>();
  const [to, setTo] = useState('');
  const [subject, setSubject] = useState('');
  const [textBody, setTextBody] = useState('');
  const [fromEmail, setFromEmail] = useState('');
  const [receivedSubject, setReceivedSubject] = useState('');
  const [receivedBody, setReceivedBody] = useState('');
  const { toast } = useToast();
  const utils = trpc.useUtils();
  const { data: mailboxes = [], isLoading } = trpc.emailMailbox.list.useQuery();
  const { data: localSandbox = { enabled: false } } = trpc.emailMailbox.localSandboxAvailability.useQuery();
  const activeMailbox = mailboxes.find((mailbox) => mailbox.id === selectedMailboxId) ?? mailboxes.find((mailbox) => mailbox.syncStatus === 'ACTIVE');
  const { data: rollout = { emailSyncEnabled: false, emailSendingEnabled: false, salesSequencesEnabled: false, dailyQueueEnabled: false } } = trpc.inbox.getSalesWorkflowSettings.useQuery();
  const { data: threads = [], refetch: refreshThreads } = trpc.emailMailbox.threads.useQuery({ mailboxId: activeMailbox?.id ?? '' }, { enabled: Boolean(activeMailbox?.id) });
  const { data: contacts = [] } = trpc.contacts.list.useQuery();
  const { data: leads = [] } = trpc.leads.list.useQuery();
  const { data: deals = [] } = trpc.deals.list.useQuery();
  const sync = trpc.emailMailbox.syncNow.useMutation({
    onSuccess: async (result) => { await Promise.all([utils.emailMailbox.list.invalidate(), refreshThreads()]); toast({ title: `Sincronização concluída: ${result.imported} mensagens atualizadas` }); },
    onError: (error) => toast({ title: 'Falha ao sincronizar', description: error.message, variant: 'error' }),
  });
  const associate = trpc.emailMailbox.associateThread.useMutation({
    onSuccess: () => refreshThreads(),
    onError: (error) => toast({ title: 'Não foi possível associar a conversa', description: error.message, variant: 'error' }),
  });
  const send = trpc.emailMailbox.send.useMutation({
    onSuccess: async () => { setTo(''); setSubject(''); setTextBody(''); await refreshThreads(); toast({ title: 'E-mail enviado pela sua caixa' }); },
    onError: (error) => toast({ title: 'Não foi possível enviar o e-mail', description: error.message, variant: 'error' }),
  });
  const createLocal = trpc.emailMailbox.createLocalMailbox.useMutation({
    onSuccess: async (mailbox) => { setSelectedMailboxId(mailbox.id); await utils.emailMailbox.list.invalidate(); toast({ title: 'Caixa local criada', description: 'Mensagens desta caixa nunca saem do ambiente local.' }); },
    onError: (error) => toast({ title: 'Não foi possível criar a caixa local', description: error.message, variant: 'error' }),
  });
  const injectReceived = trpc.emailMailbox.injectLocalReceived.useMutation({
    onSuccess: async (result) => { setReceivedSubject(''); setReceivedBody(''); await sync.mutateAsync({ mailboxId: activeMailbox!.id }); await Promise.all([utils.emailMailbox.list.invalidate(), refreshThreads()]); toast({ title: result.duplicate ? 'Mensagem já injetada' : 'Mensagem local recebida', description: result.duplicate ? 'A chave de idempotência evitou uma duplicata.' : 'A sincronização local associou e exibiu a mensagem.' }); },
    onError: (error) => toast({ title: 'Não foi possível injetar a mensagem', description: error.message, variant: 'error' }),
  });
  const connect = trpc.emailMailbox.createAuthorizationUrl.useMutation({
    onSuccess: (url) => window.location.assign(url),
    onError: (error) => toast({ title: 'Não foi possível iniciar a conexão', description: error.message, variant: 'error' }),
  });
  const disconnect = trpc.emailMailbox.disconnect.useMutation({
    onSuccess: () => utils.emailMailbox.list.invalidate(),
    onError: (error) => toast({ title: 'Não foi possível desconectar a caixa', description: error.message, variant: 'error' }),
  });

  useEffect(() => {
    const status = new URLSearchParams(window.location.search).get('status');
    if (status === 'connected') {
      toast({ title: 'Caixa conectada', description: 'A sincronização ficará disponível após a configuração do serviço de sync.' });
      window.history.replaceState({}, '', window.location.pathname);
    } else if (status === 'failed') {
      toast({ title: 'Conexão não concluída', description: 'Confira as credenciais OAuth e tente novamente.', variant: 'error' });
      window.history.replaceState({}, '', window.location.pathname);
    }
  }, [toast]);

  useEffect(() => {
    const mailboxId = new URLSearchParams(window.location.search).get('mailboxId');
    if (mailboxId && mailboxes.some((mailbox) => mailbox.id === mailboxId) && selectedMailboxId !== mailboxId) {
      setSelectedMailboxId(mailboxId);
    }
  }, [mailboxes, selectedMailboxId]);

  useEffect(() => {
    const threadId = window.location.hash.slice(1);
    if (threadId && threads.some((thread) => thread.id === decodeURIComponent(threadId))) {
      document.getElementById(decodeURIComponent(threadId))?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [threads]);

  const mailboxFor = (provider: Provider) => mailboxes.find((mailbox) => mailbox.provider === provider);

  return (
    <ProtectedRoute>
      <div className="mx-auto max-w-3xl space-y-6 p-6">
        <div>
          <h1 className="text-2xl font-semibold">Caixas de e-mail</h1>
          <p className="text-sm text-brand-muted">Conecte sua própria conta para enviar e receber mensagens pelo CRM.</p>
        </div>
        {(['GOOGLE', 'MICROSOFT'] as const).map((provider) => {
          const mailbox = mailboxFor(provider);
          return (
            <Card key={provider}>
              <CardHeader>
                <CardTitle>{provider === 'GOOGLE' ? 'Gmail' : 'Microsoft 365 / Outlook'}</CardTitle>
                <CardDescription>{mailbox ? mailbox.email : 'A conexão pertence ao vendedor que autorizou a conta.'}</CardDescription>
              </CardHeader>
              <CardContent>
                {mailbox ? (
                  <div className="flex items-center justify-between gap-3">
                    <div className="text-sm">
                      <div>{mailbox.syncStatus === 'ACTIVE' ? 'Conectada' : mailbox.syncStatus}</div>
                      {mailbox.lastSyncedAt && <div className="text-xs text-brand-muted">Última sincronização: {new Date(mailbox.lastSyncedAt).toLocaleString()}</div>}
                      {mailbox.lastSyncError && <div className="text-xs text-red-600">{mailbox.lastSyncError}</div>}
                    </div>
                    <Button variant="outline" disabled={disconnect.isPending} onClick={() => disconnect.mutate({ mailboxId: mailbox.id })}>Desconectar</Button>
                  </div>
                ) : (
                  <Button disabled={isLoading || connect.isPending} onClick={() => connect.mutate({ provider })}>
                    Conectar {provider === 'GOOGLE' ? 'Gmail' : 'Microsoft 365'}
                  </Button>
                )}
              </CardContent>
            </Card>
          );
        })}
        {localSandbox.enabled && <Card>
          <CardHeader><CardTitle>Caixa simulada local</CardTitle><CardDescription>Somente desenvolvimento/testes. Envio e recebimento ficam dentro deste ambiente.</CardDescription></CardHeader>
          <CardContent><Button variant="outline" disabled={createLocal.isPending || mailboxes.some((mailbox) => mailbox.provider === 'LOCAL')} onClick={() => createLocal.mutate()}>{mailboxes.some((mailbox) => mailbox.provider === 'LOCAL') ? 'Caixa local disponível' : createLocal.isPending ? 'Criando…' : 'Criar caixa simulada'}</Button></CardContent>
        </Card>}
        {activeMailbox && <Card>
          <CardHeader>
            <div className="flex items-center justify-between gap-3">
              <div><CardTitle>Histórico sincronizado</CardTitle><CardDescription>Mensagens da caixa {activeMailbox.email}</CardDescription></div>
              {mailboxes.length > 1 && <select aria-label="Selecionar caixa de e-mail" className="rounded-md border border-brand-border bg-brand-surface px-2 py-1 text-sm" value={activeMailbox.id} onChange={(event) => setSelectedMailboxId(event.target.value)}>{mailboxes.map((mailbox) => <option key={mailbox.id} value={mailbox.id}>{mailbox.email}</option>)}</select>}
              <Button variant="outline" disabled={(activeMailbox.provider !== 'LOCAL' && !rollout.emailSyncEnabled) || sync.isPending} onClick={() => sync.mutate({ mailboxId: activeMailbox.id })}>{sync.isPending ? 'Sincronizando…' : activeMailbox.provider === 'LOCAL' || rollout.emailSyncEnabled ? 'Sincronizar agora' : 'Sync desativado'}</Button>
            </div>
          </CardHeader>
          <CardContent className="space-y-3">
            {threads.length === 0 ? <p className="text-sm text-brand-muted">Nenhuma conversa sincronizada ainda.</p> : threads.map((thread) => {
              const latest = thread.messages[0];
              return <article id={thread.id} key={thread.id} className="space-y-2 rounded-md border border-brand-border p-3">
                <div className="font-medium">{thread.subject || '(sem assunto)'}</div>
                <div className="text-xs text-brand-muted">{latest?.fromEmail} · {latest?.direction === 'INBOUND' ? 'Recebido' : 'Enviado'}{latest?.receivedAt || latest?.sentAt ? ` · ${new Date(latest.receivedAt || latest.sentAt!).toLocaleString()}` : ''}</div>
                {thread.associationStatus === 'NEEDS_REVIEW' && <div className="text-xs font-medium text-amber-700">Associação com o CRM pendente de revisão</div>}
                <p className="whitespace-pre-wrap text-sm">{(latest?.textBody || '').slice(0, 500)}</p>
                <div className="flex flex-wrap gap-2">
                  <select aria-label="Associar contato" className="rounded-md border border-brand-border bg-brand-surface px-2 py-1 text-xs" value={thread.contactId || ''} onChange={(event) => associate.mutate({ mailboxId: activeMailbox.id, threadId: thread.id, contactId: event.target.value || null, leadId: thread.leadId, dealId: thread.dealId })}>
                    <option value="">Sem contato</option>{contacts.map((contact: any) => <option key={contact.id} value={contact.id}>{contact.name}</option>)}
                  </select>
                  <select aria-label="Associar lead" className="rounded-md border border-brand-border bg-brand-surface px-2 py-1 text-xs" value={thread.leadId || ''} onChange={(event) => associate.mutate({ mailboxId: activeMailbox.id, threadId: thread.id, contactId: thread.contactId, leadId: event.target.value || null, dealId: thread.dealId })}>
                    <option value="">Sem lead</option>{leads.map((lead: any) => <option key={lead.id} value={lead.id}>{lead.name}</option>)}
                  </select>
                  <select aria-label="Associar negócio" className="rounded-md border border-brand-border bg-brand-surface px-2 py-1 text-xs" value={thread.dealId || ''} onChange={(event) => associate.mutate({ mailboxId: activeMailbox.id, threadId: thread.id, contactId: thread.contactId, leadId: thread.leadId, dealId: event.target.value || null })}>
                    <option value="">Sem negócio</option>{deals.map((deal: any) => <option key={deal.id} value={deal.id}>{deal.title}</option>)}
                  </select>
                </div>
              </article>;
            })}
          </CardContent>
        </Card>}
        {activeMailbox && <Card>
          <CardHeader><CardTitle>Escrever e-mail</CardTitle><CardDescription>O envio usa a conta conectada de {activeMailbox.email}.</CardDescription></CardHeader>
          <CardContent className="space-y-3">
            {activeMailbox.provider !== 'LOCAL' && !rollout.emailSendingEnabled && <p className="text-sm text-amber-700">O envio está desativado para este tenant. Um gerente pode habilitá-lo em Configurações → Fluxo comercial.</p>}
            <Input aria-label="Destinatário" type="email" placeholder="Destinatário" value={to} onChange={(event) => setTo(event.target.value)} />
            <Input aria-label="Assunto" placeholder="Assunto" value={subject} onChange={(event) => setSubject(event.target.value)} />
            <Textarea aria-label="Mensagem" placeholder="Escreva sua mensagem" value={textBody} onChange={(event) => setTextBody(event.target.value)} />
            <Button disabled={(activeMailbox.provider !== 'LOCAL' && !rollout.emailSendingEnabled) || !to || !subject.trim() || !textBody.trim() || send.isPending} onClick={() => send.mutate({ mailboxId: activeMailbox.id, to, subject, textBody, idempotencyKey: crypto.randomUUID() })}>{send.isPending ? 'Enviando…' : activeMailbox.provider === 'LOCAL' ? 'Simular envio' : 'Enviar e-mail'}</Button>
          </CardContent>
        </Card>}
        {activeMailbox?.provider === 'LOCAL' && <Card>
          <CardHeader><CardTitle>Simular recebimento</CardTitle><CardDescription>A mensagem entra na mesma caixa e conversa usada pelo histórico do CRM.</CardDescription></CardHeader>
          <CardContent className="space-y-3">
            <Input aria-label="Remetente simulado" type="email" placeholder="Remetente (ex.: contato@example.test)" value={fromEmail} onChange={(event) => setFromEmail(event.target.value)} />
            <Input aria-label="Assunto recebido" placeholder="Assunto" value={receivedSubject} onChange={(event) => setReceivedSubject(event.target.value)} />
            <Textarea aria-label="Corpo recebido" placeholder="Conteúdo da mensagem" value={receivedBody} onChange={(event) => setReceivedBody(event.target.value)} />
            <Button disabled={!fromEmail || !receivedSubject.trim() || !receivedBody.trim() || injectReceived.isPending} onClick={() => injectReceived.mutate({ mailboxId: activeMailbox.id, fromEmail, subject: receivedSubject, textBody: receivedBody, idempotencyKey: crypto.randomUUID() })}>{injectReceived.isPending ? 'Injetando…' : 'Injetar e sincronizar recebimento'}</Button>
          </CardContent>
        </Card>}
      </div>
    </ProtectedRoute>
  );
}
