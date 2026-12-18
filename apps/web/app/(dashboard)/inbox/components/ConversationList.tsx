'use client';

import { formatDistanceToNow } from 'date-fns';
import { useI18n } from '@/providers/i18n-provider';

import { ConversationListItem } from './ConversationListItem';

type ConversationStatus = 'OPEN' | 'PENDING' | 'RESOLVED' | 'CLOSED' | string;

type ConversationListItemData = {
  id: string;
  status: ConversationStatus;
  displayName: string;
  channel: string | null;
  lastMessageAt: string | null;
  preview: string | null;
  agentName?: string | null;
};

interface ConversationListProps {
  conversations: ConversationListItemData[];
  selectedId?: string;
  onSelect: (id: string) => void;
  unreadIds?: string[];
}

function formatRelativeTime(isoDate: string | null): string {
  if (!isoDate) {
    return '';
  }

  const date = new Date(isoDate);

  if (Number.isNaN(date.getTime())) {
    return '';
  }

  return formatDistanceToNow(date, { addSuffix: true });
}

export function ConversationList({ conversations, selectedId, onSelect, unreadIds }: ConversationListProps) {
  const { t } = useI18n();

  if (conversations.length === 0) {
    return (
      <div className="flex h-full items-center justify-center px-4 text-center text-sm text-brand-muted">
        {t('inbox.realtime.list.empty')}
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col overflow-hidden">
      <div className="flex-1 overflow-y-auto">
        <div className="divide-y divide-brand-border">
          {conversations.map((conversation) => (
            <ConversationListItem
              key={conversation.id}
              id={conversation.id}
              status={conversation.status}
              displayName={conversation.displayName}
              channel={conversation.channel}
              preview={conversation.preview}
              timestamp={formatRelativeTime(conversation.lastMessageAt)}
              selected={conversation.id === selectedId}
              hasNotification={unreadIds?.includes(conversation.id)}
              previewFallback={t('inbox.realtime.list.item.previewFallback')}
              agentName={conversation.agentName}
              onSelect={() => onSelect(conversation.id)}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
