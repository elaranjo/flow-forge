'use client';

import { Bot, Globe, MessageCircle, Phone, UserCircle } from 'lucide-react';

type ConversationStatus = 'OPEN' | 'PENDING' | 'RESOLVED' | 'CLOSED' | string;

interface ConversationListItemProps {
  id: string;
  status: ConversationStatus;
  displayName: string;
  channel: string | null;
  preview: string | null;
  timestamp: string;
  selected?: boolean;
  hasNotification?: boolean;
  previewFallback: string;
  agentName?: string | null;
  onSelect: () => void;
}

function getStatusIcon(status: ConversationStatus) {
  if (status === 'OPEN') return Bot;
  if (status === 'PENDING') return UserCircle;
  return UserCircle;
}

function getStatusIconColor(status: ConversationStatus): string {
  if (status === 'OPEN') return 'text-green-500';
  if (status === 'PENDING') return 'text-amber-500';
  if (status === 'RESOLVED') return 'text-blue-500';
  if (status === 'CLOSED') return 'text-gray-400';
  return 'text-brand-muted';
}

function getChannelIcon(channel: string | null) {
  if (!channel) return MessageCircle;

  const upper = channel.toUpperCase();

  if (upper === 'TELEGRAM') return MessageCircle;
  if (upper === 'WHATSAPP') return Phone;
  if (upper === 'WEB') return Globe;

  return MessageCircle;
}

function getChannelIconColor(channel: string | null): string {
  if (!channel) return 'text-brand-muted';

  const upper = channel.toUpperCase();

  if (upper === 'TELEGRAM') return 'text-sky-500';
  if (upper === 'WHATSAPP') return 'text-emerald-500';
  if (upper === 'WEB') return 'text-purple-500';

  return 'text-brand-muted';
}

export function ConversationListItem({
  id,
  status,
  displayName,
  channel,
  preview,
  timestamp,
  selected,
  hasNotification,
  previewFallback,
  agentName,
  onSelect,
}: ConversationListItemProps) {
  /* eslint-disable react-hooks/static-components */
  const Icon = getStatusIcon(status);
  const iconColor = getStatusIconColor(status);
  const ChannelIcon = getChannelIcon(channel);
  const channelIconColor = getChannelIconColor(channel);


  return (
    <button
      type="button"
      onClick={onSelect}
      className={`flex w-full items-start gap-3 px-3 py-3 text-left text-sm transition-colors ${
        selected ? 'bg-brand-surface-muted' : hasNotification ? 'bg-brand-surface-muted/60' : 'hover:bg-brand-surface-muted'
      }`}
    >
      <div className="mt-0.5 flex h-6 items-center gap-1">
        <div className="flex h-6 w-6 items-center justify-center rounded-full bg-brand-surface-muted">
          <Icon className={`h-4 w-4 ${iconColor}`} />
        </div>
        <ChannelIcon className={`h-4 w-4 ${channelIconColor}`} />
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex items-center justify-between gap-2">
          <p className="truncate font-medium">{displayName}</p>
          <div className="flex items-center gap-1">
            {hasNotification && !selected && (
              <span className="h-2 w-2 rounded-full bg-brand-primary" aria-hidden="true" />
            )}
            {timestamp && (
              <span className="whitespace-nowrap text-[11px] text-brand-muted">{timestamp}</span>
            )}
          </div>
        </div>
        {agentName && (
          <span className="inline-flex items-center gap-1 mt-0.5 text-[10px] text-purple-600 bg-purple-50 px-1.5 py-0.5 rounded-full">
            <Bot className="h-2.5 w-2.5" />
            {agentName}
          </span>
        )}
        <p className="mt-1 truncate text-xs text-brand-muted">
          {preview || previewFallback}
        </p>
      </div>
    </button>
  );
}
