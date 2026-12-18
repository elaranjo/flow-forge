'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { trpc } from '@/lib/trpc';
import { Button, useToast } from '@flowforge/ui';
import { useI18n } from '@/providers/i18n-provider';

import { MessageBubble } from './MessageBubble';
import { ChatInput } from './ChatInput';

type ConversationStatus = 'OPEN' | 'PENDING' | 'RESOLVED' | 'CLOSED' | string;

interface ChatPanelProps {
  conversationId?: string;
  status?: ConversationStatus;
  customerNumber?: string | null;
  assigneeId?: string | null;
  assignedGroupId?: string | null;
  handoverInfo?: {
    assignedTo?: { id?: string; name?: string };
    reason?: string;
  };
}

export function ChatPanel({ conversationId, status, customerNumber, assigneeId, assignedGroupId, handoverInfo }: ChatPanelProps) {
  const { toast } = useToast();
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const { t } = useI18n();
  const [inboundLeadName, setInboundLeadName] = useState('');
  const [inboundLeadEmail, setInboundLeadEmail] = useState('');

  const enabled = Boolean(conversationId);

  const {
    data,
    isLoading,
    error,
    refetch,
  } = trpc.inbox.getMessages.useQuery(
    { conversationId: conversationId as string, page: 1, pageSize: 100 },
    { enabled },
  );

  const utils = trpc.useUtils();
  const { data: assignees = [] } = trpc.inbox.listAssignees.useQuery();
  const { data: assignmentGroups = [] } = trpc.inbox.listAssignmentGroups.useQuery();
  const { data: inboundAssociation } = trpc.inbox.getInboundAssociation.useQuery(
    { conversationId: conversationId ?? '' },
    { enabled: Boolean(conversationId) },
  );
  const associateInbound = trpc.inbox.associateInboundLead.useMutation({
    onSuccess: async () => {
      await utils.inbox.getInboundAssociation.invalidate({ conversationId: conversationId as string });
      await utils.inbox.list.invalidate();
      await utils.inbox.nextActions.invalidate();
      toast({ title: t('inbox.realtime.panel.inboundAssociation.title') });
    },
    onError: (err) => toast({ title: t('inbox.realtime.panel.inboundAssociation.saveError'), description: err.message, variant: 'error' }),
  });
  const createInboundLead = trpc.inbox.createInboundLead.useMutation({
    onSuccess: async () => {
      await utils.inbox.getInboundAssociation.invalidate({ conversationId: conversationId as string });
      await utils.inbox.list.invalidate();
      await utils.inbox.nextActions.invalidate();
      setInboundLeadName('');
      setInboundLeadEmail('');
      toast({ title: t('inbox.realtime.panel.inboundAssociation.created') });
    },
    onError: (err) => toast({ title: t('inbox.realtime.panel.inboundAssociation.createError'), description: err.message, variant: 'error' }),
  });

  const takeOverMutation = trpc.inbox.takeOver.useMutation({
    onSuccess: async () => {
      await utils.inbox.list.invalidate();
      await utils.inbox.nextActions.invalidate();
      await refetch();
      toast({ title: t('inbox.realtime.panel.toasts.takeOverSuccess') });
    },
    onError: (err) => {
      toast({
        title: t('inbox.realtime.panel.toasts.takeOverError'),
        description: err.message,
        variant: 'error',
      });
    },
  });

  const releaseMutation = trpc.inbox.release.useMutation({
    onSuccess: async () => {
      await utils.inbox.list.invalidate();
      await utils.inbox.nextActions.invalidate();
      await refetch();
      toast({ title: t('inbox.realtime.panel.toasts.releaseSuccess') });
    },
    onError: (err) => {
      toast({
        title: t('inbox.realtime.panel.toasts.releaseError'),
        description: err.message,
        variant: 'error',
      });
    },
  });

  const closeMutation = trpc.inbox.close.useMutation({
    onSuccess: async () => {
      await utils.inbox.list.invalidate();
      await utils.inbox.nextActions.invalidate();
      await refetch();
      toast({ title: t('inbox.realtime.panel.toasts.closeSuccess') });
    },
    onError: (err) => {
      toast({
        title: t('inbox.realtime.panel.toasts.closeError'),
        description: err.message,
        variant: 'error',
      });
    },
  });

  const assignMutation = trpc.inbox.assignAgent.useMutation({
    onSuccess: async () => {
      await utils.inbox.list.invalidate();
      await utils.inbox.nextActions.invalidate();
      await refetch();
      toast({ title: t('inbox.realtime.panel.toasts.takeOverSuccess') });
    },
    onError: (err) => toast({ title: t('inbox.realtime.panel.toasts.takeOverError'), description: err.message, variant: 'error' }),
  });

  useEffect(() => {
    if (bottomRef.current) {
      bottomRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [data?.messages?.length]);

  if (!conversationId) {
    return (
      <div className="flex h-full w-full items-center justify-center text-sm text-brand-muted">
        {t('inbox.realtime.panel.noSelection')}
      </div>
    );
  }

  const effectiveStatus = status || 'OPEN';
  const canSendMessages = effectiveStatus !== 'OPEN' && effectiveStatus !== 'CLOSED';
  const showInput = canSendMessages;

  const messages =
    data?.messages.map((message) => ({
      id: (message as any).id,
      sender: message.sender as 'VISITOR' | 'AGENT' | 'SYSTEM',
      content: message.content,
      deliveryStatus: (message.metadata as Record<string, unknown> | null)?.deliveryStatus as 'SENDING' | 'SENT' | 'FAILED' | 'UNKNOWN' | undefined,
      createdAt:
        typeof message.createdAt === 'string'
          ? message.createdAt
          : message.createdAt.toISOString(),
    })) ?? [];

  return (
    <div className="flex h-full w-full flex-col bg-brand-surface">
      <div className="flex items-center justify-between border-b border-brand-border px-4 py-3">
        <div>
          <div className="text-sm font-medium">
            {customerNumber || t('inbox.realtime.panel.headerTitleFallback')}
          </div>
          <div className="flex items-center gap-2 text-xs text-brand-muted">
            <span>{t('inbox.realtime.panel.statusLabel')}: {effectiveStatus || t('inbox.realtime.panel.statusUnknown')}</span>
          </div>
        </div>
        <div className="flex gap-2">
          {effectiveStatus === 'OPEN' && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => takeOverMutation.mutate({ conversationId })}
              disabled={takeOverMutation.isPending}
            >
              {t('inbox.realtime.panel.buttons.takeOver')}
            </Button>
          )}
          {effectiveStatus === 'PENDING' && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => releaseMutation.mutate({ conversationId })}
              disabled={releaseMutation.isPending}
            >
              {t('inbox.realtime.panel.buttons.release')}
            </Button>
          )}
          {effectiveStatus !== 'CLOSED' && (
            <select
              aria-label="Transfer conversation to a teammate"
              className="h-9 rounded-md border border-brand-border bg-brand-surface px-2 text-xs"
              value={assigneeId ?? (assignedGroupId ? `group:${assignedGroupId}` : '')}
              disabled={assignMutation.isPending}
              onChange={(event) => {
                if (event.target.value.startsWith('group:')) assignMutation.mutate({ conversationId, groupId: event.target.value.slice('group:'.length) });
                else if (event.target.value) assignMutation.mutate({ conversationId, assigneeId: event.target.value });
              }}
            >
              <option value="">Transfer to…</option>
              <optgroup label="Sellers">
              {assignees.map((user) => <option key={user.id} value={user.id}>{user.name || user.email}</option>)}
              </optgroup>
              <optgroup label="Teams">
                {assignmentGroups.map((group) => <option key={group.id} value={`group:${group.id}`}>{group.name}</option>)}
              </optgroup>
            </select>
          )}
          {effectiveStatus !== 'CLOSED' && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => closeMutation.mutate({ conversationId })}
              disabled={closeMutation.isPending}
            >
              {t('inbox.realtime.panel.buttons.close')}
            </Button>
          )}
        </div>
      </div>

      {handoverInfo && (
        <div className="bg-brand-info/10 border-b border-brand-border px-4 py-3 text-sm text-brand-info">
          <p>{t('inbox.realtime.panel.banner.handover')}</p>
          {handoverInfo.assignedTo?.name && (
            <p className="mt-1">
              {t('inbox.realtime.panel.banner.assignedTo', {
                name: handoverInfo.assignedTo.name,
              })}
            </p>
          )}
          {handoverInfo.reason && (
            <p className="mt-1">
              {t('inbox.realtime.panel.banner.reason', {
                reason: handoverInfo.reason,
              })}
            </p>
          )}
        </div>
      )}

      {conversationId && inboundAssociation && ['AMBIGUOUS', 'CONTACT_MATCHED_LEAD_AMBIGUOUS', 'NEEDS_REVIEW'].includes(inboundAssociation.status) && (
        <div className="border-b border-brand-border bg-brand-info/5 px-4 py-3">
          <p className="text-sm font-medium">{t('inbox.realtime.panel.inboundAssociation.title')}</p>
          <p className="mt-1 text-xs text-brand-muted">{t('inbox.realtime.panel.inboundAssociation.description')}</p>
          {inboundAssociation.candidateContacts.length > 0 && (
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <span className="text-xs text-brand-muted">{t('inbox.realtime.panel.inboundAssociation.contacts')}:</span>
              {inboundAssociation.candidateContacts.map((contact) => <Button key={contact.id} size="sm" variant="outline" disabled={associateInbound.isPending} onClick={() => associateInbound.mutate({ conversationId, contactId: contact.id })}>{contact.name}</Button>)}
            </div>
          )}
          {inboundAssociation.candidateLeads.length > 0 && (
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <span className="text-xs text-brand-muted">{t('inbox.realtime.panel.inboundAssociation.leads')}:</span>
              {inboundAssociation.candidateLeads.map((lead) => <Button key={lead.id} size="sm" variant="outline" disabled={associateInbound.isPending} onClick={() => associateInbound.mutate({ conversationId, leadId: lead.id })}>{lead.name}</Button>)}
            </div>
          )}
          {!inboundAssociation.leadId && !['AMBIGUOUS', 'CONTACT_MATCHED_LEAD_AMBIGUOUS', 'NEEDS_REVIEW'].includes(inboundAssociation.status) && (
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <input className="h-9 rounded-md border border-brand-border bg-background px-3 text-sm" value={inboundLeadName} onChange={(event) => setInboundLeadName(event.target.value)} placeholder={t('inbox.realtime.panel.inboundAssociation.leadName')} aria-label={t('inbox.realtime.panel.inboundAssociation.leadName')} />
              <input className="h-9 rounded-md border border-brand-border bg-background px-3 text-sm" value={inboundLeadEmail} onChange={(event) => setInboundLeadEmail(event.target.value)} placeholder={t('inbox.realtime.panel.inboundAssociation.leadEmail')} aria-label={t('inbox.realtime.panel.inboundAssociation.leadEmail')} />
              <Button size="sm" disabled={createInboundLead.isPending || inboundLeadName.trim().length < 2} onClick={() => createInboundLead.mutate({ conversationId, name: inboundLeadName.trim(), ...(inboundLeadEmail.trim() ? { email: inboundLeadEmail.trim() } : {}) })}>{createInboundLead.isPending ? t('inbox.realtime.panel.inboundAssociation.saving') : t('inbox.realtime.panel.inboundAssociation.createLead')}</Button>
            </div>
          )}
          {inboundAssociation.leadId && <Link className="mt-3 inline-block text-sm text-brand-primary underline" href={`/crm/leads/${inboundAssociation.leadId}`}>{t('inbox.realtime.panel.inboundAssociation.openLead')}</Link>}
          {associateInbound.isPending && <p className="mt-2 text-xs text-brand-muted">{t('inbox.realtime.panel.inboundAssociation.saving')}</p>}
        </div>
      )}

      <div className="flex-1 overflow-y-auto px-4 py-3 space-y-2">
        {isLoading ? (
          <div className="flex h-full items-center justify-center text-sm text-brand-muted">
            {t('inbox.realtime.panel.loading')}
          </div>
        ) : error ? (
          <div className="flex h-full items-center justify-center px-4 text-center text-sm text-red-500">
            {error.message}
          </div>
        ) : messages.length === 0 ? (
          <div className="flex h-full items-center justify-center text-sm text-brand-muted">
            {t('inbox.realtime.panel.empty')}
          </div>
        ) : (
          messages.map((message) => (
            <MessageBubble
              key={message.id}
              sender={message.sender}
              content={message.content}
              createdAt={message.createdAt}
              deliveryStatus={message.deliveryStatus}
            />
          ))
        )}
        <div ref={bottomRef} />
      </div>

      {showInput && (
        <div className="border-t border-brand-border px-4 py-3">
          {conversationId && canSendMessages && <ChatInput conversationId={conversationId} />}
          {conversationId && !canSendMessages && (
            <p className="text-sm text-brand-muted">
              {t('inbox.realtime.panel.inputDisabledBot')}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
