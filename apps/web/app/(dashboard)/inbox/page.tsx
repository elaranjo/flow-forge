'use client';

import { useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { ProtectedRoute } from '@/components/auth/protected-route';
import { trpc } from '@/lib/trpc';
import { useInboxRealtime } from '@flowforge/ui/src/hooks/useInboxRealtime';
import { useI18n } from '@/providers/i18n-provider';
import { useToast } from '@flowforge/ui';
import { ConversationList } from './components/ConversationList';
import { ChatPanel } from './components/ChatPanel';

type ConversationStatus = 'OPEN' | 'PENDING' | 'RESOLVED' | 'CLOSED' | string;

export default function InboxPage() {
  const searchParams = useSearchParams();
  const [selectedConversationId, setSelectedConversationId] = useState<string | undefined>(undefined);
  const [unreadIds, setUnreadIds] = useState<string[]>([]);
  const [conversationStatuses, setConversationStatuses] = useState<Record<string, ConversationStatus>>({});
  const [handoverMeta, setHandoverMeta] = useState<Record<string, { assignedTo?: { id?: string; name?: string }; reason?: string }>>({});
  const { t } = useI18n();
  const { toast } = useToast();

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (!('Notification' in window)) return;
    if (Notification.permission === 'default') {
      Notification.requestPermission();
    }
  }, []);

  const utils = trpc.useUtils();
  const { data: tenantData } = trpc.tenant.getTenant.useQuery();
  const tenantId = tenantData?.tenant?.id ?? '';

  useEffect(() => {
    const conversationId = searchParams.get('conversationId');
    if (!conversationId) return;
    setSelectedConversationId(conversationId);
  }, [searchParams]);

  const { data: omnichannelData, isLoading, error } = trpc.inbox.list.useQuery(
    { page: 1, pageSize: 30 },
  );

  const conversations =
    omnichannelData?.conversations?.map((conversation) => ({
      id: conversation.id,
      status: conversation.status,
      customerNumber: conversation.customerNumber,
      displayName:
        conversation.displayName ||
        conversation.customerNumber ||
        conversation.id,
      channel: conversation.channel ?? null,
      lastMessageAt: conversation.lastMessageAt ? new Date(conversation.lastMessageAt).toISOString() : null,
      preview: conversation.preview,
      agentName: null,
      assignee: conversation.assignee,
      assignedGroup: conversation.assignedGroup,
    })) ?? [];

  const selectedConversation = conversations.find((item) => item.id === selectedConversationId);
  const selectedStatusOverride = selectedConversationId
    ? conversationStatuses[selectedConversationId] ?? selectedConversation?.status
    : selectedConversation?.status;
  const selectedHandoverInfo = selectedConversationId ? handoverMeta[selectedConversationId] : undefined;

  useInboxRealtime(tenantId, (evt) => {
    const conversationId = evt?.conversationId as string | undefined;
    const sender = evt?.sender as string | undefined;
    const content = evt?.content as string | undefined;
    const eventType = evt?.eventType as string | undefined;
    if (!conversationId) return;

    if (eventType === 'conversation.status') {
      const status = evt?.status as ConversationStatus | undefined;
      if (status) {
        setConversationStatuses((prev) => ({ ...prev, [conversationId]: status }));
      }

      const metadata = (evt?.metadata ?? {}) as { handover?: boolean; reason?: string };
      const assignedTo = evt?.assignedTo as { id?: string; name?: string } | undefined;

      if (metadata?.handover) {
        setHandoverMeta((prev) => ({
          ...prev,
          [conversationId]: {
            assignedTo,
            reason: metadata.reason,
          },
        }));

        if (
          typeof window !== 'undefined' &&
          typeof document !== 'undefined' &&
          document.visibilityState === 'hidden' &&
          'Notification' in window &&
          Notification.permission === 'granted'
        ) {
          const body = assignedTo?.name
            ? t('inbox.realtime.panel.banner.assignedTo', { name: assignedTo.name })
            : t('inbox.realtime.panel.banner.handover');

          new Notification(t('inbox.realtime.notifications.handoverTitle'), {
            body,
            tag: conversationId,
          });
        } else if (assignedTo?.name) {
          toast({
            title: t('inbox.realtime.notifications.handoverTitle'),
            description: t('inbox.realtime.panel.banner.assignedTo', { name: assignedTo.name }),
          });
        } else {
          toast({
            title: t('inbox.realtime.notifications.handoverTitle'),
            description: t('inbox.realtime.panel.banner.handover'),
          });
        }
      } else {
        setHandoverMeta((prev) => {
          if (!(conversationId in prev)) {
            return prev;
          }
          const next = { ...prev };
          delete next[conversationId];
          return next;
        });
      }

      if (conversationId === selectedConversationId) {
        utils.inbox.getMessages.invalidate();
      }

      utils.inbox.list.invalidate();
      return;
    }

    if (eventType === 'message.delivery.updated') {
      if (conversationId === selectedConversationId) utils.inbox.getMessages.invalidate();
      utils.inbox.list.invalidate();
      return;
    }

    if (
      conversationId !== selectedConversationId &&
      sender === 'VISITOR' &&
      typeof window !== 'undefined' &&
      typeof document !== 'undefined' &&
      document.visibilityState === 'hidden' &&
      'Notification' in window &&
      Notification.permission === 'granted' &&
      content
    ) {
      new Notification(t('inbox.realtime.notifications.newMessageTitle'), {
        body: content,
        tag: conversationId,
      });
    }

    if (conversationId === selectedConversationId) {
      utils.inbox.getMessages.invalidate();
      setUnreadIds((prev) => prev.filter((id) => id !== conversationId));
    } else {
      setUnreadIds((prev) => (prev.includes(conversationId) ? prev : [...prev, conversationId]));
    }

    utils.inbox.list.invalidate();
  });

  useEffect(() => {
    if (!selectedConversationId) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- intentional state sync from external data source
    setUnreadIds((prev) => prev.filter((id) => id !== selectedConversationId));
  }, [selectedConversationId]);

  return (
    <ProtectedRoute>
      <div className="flex h-[calc(100vh-8rem)] w-full overflow-hidden bg-brand-surface text-brand-foreground">
        <div className="w-72 md:w-80 lg:w-96 border-r border-brand-border flex flex-col">
          <div className="px-4 py-3 border-b border-brand-border">
            <div className="flex items-center justify-between mb-2">
              <h1 className="text-lg font-semibold">{t('inbox.realtime.headerTitle')}</h1>
            </div>
            <p className="text-xs text-brand-muted">
              {t('inbox.realtime.headerSubtitle')}
            </p>
          </div>
          <div className="flex-1 overflow-hidden">
            {isLoading ? (
              <div className="flex h-full items-center justify-center text-sm text-brand-muted">
                {t('inbox.realtime.list.loading')}
              </div>
            ) : error ? (
              <div className="flex h-full items-center justify-center px-4 text-center text-sm text-red-500">
                {error.message}
              </div>
            ) : (
              <ConversationList
                conversations={conversations}
                selectedId={selectedConversationId}
                unreadIds={unreadIds}
                onSelect={setSelectedConversationId}
              />
            )}
          </div>
        </div>
        <div className="flex-1 flex flex-col">
          <ChatPanel
            conversationId={selectedConversationId}
            status={selectedStatusOverride as any}
            customerNumber={selectedConversation?.customerNumber ?? null}
            assigneeId={selectedConversation?.assignee?.id ?? null}
            assignedGroupId={selectedConversation?.assignedGroup?.id ?? null}
            handoverInfo={selectedHandoverInfo}
          />
        </div>
      </div>
    </ProtectedRoute>
  );
}
