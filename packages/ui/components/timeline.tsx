import * as React from 'react';
import { Clock, User, CheckCircle2, XCircle, AlertCircle, MessageSquare } from 'lucide-react';
import { cn } from '../lib/utils';

export interface TimelineItem {
  id: string;
  action: string;
  user?: {
    name?: string | null;
    email: string;
  } | null;
  createdAt: Date | string;
  metadata?: any;
  eventType?: string;
  occurredAt?: Date | string;
  actor?: { name?: string | null; email: string } | null;
  channel?: string | null;
  source?: { type: string; id: string } | null;
  sourcePath?: string | null;
  relatedEntity?: { id: string; name: string | null } | null;
}

export interface TimelineProps {
  items: TimelineItem[];
  className?: string;
  isLoading?: boolean;
  error?: boolean;
  hasMore?: boolean;
  onLoadMore?: () => void;
}

const getActionIcon = (action: string) => {
  switch (action) {
    case 'created':
      return <CheckCircle2 className="w-4 h-4 text-brand-success" />;
    case 'updated':
      return <AlertCircle className="w-4 h-4 text-brand-primary" />;
    case 'deleted':
      return <XCircle className="w-4 h-4 text-brand-danger" />;
    case 'status_changed':
      return <AlertCircle className="w-4 h-4 text-brand-warning" />;
    case 'assigned':
      return <User className="w-4 h-4 text-brand-accent" />;
    case 'commented':
      return <MessageSquare className="w-4 h-4 text-brand-primary" />;
    default:
      return <Clock className="w-4 h-4 text-brand-muted" />;
  }
};

const getActionLabel = (action: string, metadata?: Record<string, any>) => {
  switch (action) {
    case 'task_created':
      return metadata?.title ? `Created task: ${metadata.title}` : 'Created task';
    case 'task_updated':
      return metadata?.title ? `Updated task: ${metadata.title}` : 'Updated task';
    case 'message_user':
      return 'User message';
    case 'message_visitor':
      return 'Customer message';
    case 'message_agent':
      return 'Agent reply';
    case 'email_inbound':
      return 'Received email';
    case 'email_outbound':
    case 'email_sent':
      return 'Sent email';
    case 'meeting_scheduled':
      return 'Meeting scheduled';
    case 'lead_converted':
      return 'Lead converted';
    case 'deal_stage_changed':
      return 'Deal stage changed';
    case 'deal_expected_close_changed':
      return 'Expected close date changed';
    case 'created':
      return 'Created';
    case 'updated':
      return 'Updated';
    case 'deleted':
      return 'Deleted';
    case 'status_changed':
      return metadata?.from && metadata?.to
        ? `Changed status from ${metadata.from} to ${metadata.to}`
        : 'Changed status';
    case 'assigned':
      return 'Assigned';
    case 'commented':
      return 'Commented';
    default:
      return action.replaceAll('_', ' ');
  }
};

const formatDate = (date: Date | string) => {
  const d = typeof date === 'string' ? new Date(date) : date;
  const now = new Date();
  const diff = now.getTime() - d.getTime();
  const seconds = Math.floor(diff / 1000);
  const minutes = Math.floor(seconds / 60);
  const hours = Math.floor(minutes / 60);
  const days = Math.floor(hours / 24);

  if (days > 7) {
    return d.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: d.getFullYear() !== now.getFullYear() ? 'numeric' : undefined,
    });
  }
  if (days > 0) return `${days}d ago`;
  if (hours > 0) return `${hours}h ago`;
  if (minutes > 0) return `${minutes}m ago`;
  return 'Just now';
};

export function Timeline({ items, className, isLoading, error, hasMore, onLoadMore }: TimelineProps) {
  if (error) return <div className={cn('py-6 text-sm text-brand-danger', className)}>Could not load timeline.</div>;
  if (isLoading && items.length === 0) return <div className={cn('py-6 text-sm text-brand-muted', className)}>Loading timeline…</div>;
  if (!items || items.length === 0) {
    return (
      <div className={cn('text-center py-8 text-brand-muted', className)}>
        <Clock className="w-8 h-8 mx-auto mb-2 opacity-50" />
        <p>No activity yet</p>
        {hasMore && onLoadMore && (
          <button type="button" onClick={onLoadMore} disabled={isLoading} className="mt-3 text-sm text-primary hover:underline disabled:opacity-50">
            {isLoading ? 'Loading…' : 'Load more'}
          </button>
        )}
      </div>
    );
  }

  return (
    <div className={cn('space-y-4', className)}>
      {items.map((item, index) => (
        <div key={item.id} className="flex gap-3">
          {/* Icon */}
          <div className="flex flex-col items-center">
            <div className="w-8 h-8 rounded-full bg-brand-surface-muted flex items-center justify-center">
              {getActionIcon(item.action)}
            </div>
            {index < items.length - 1 && (
              <div className="w-px h-full bg-brand-border mt-2" />
            )}
          </div>

          {/* Content */}
          <div className="flex-1 pb-4">
            <div className="flex items-start justify-between gap-2">
              <div className="flex-1">
                <p className="text-sm font-medium text-brand-foreground">
                  {getActionLabel(item.action, item.metadata)}
                </p>
                {item.user && (
                  <p className="text-xs text-brand-muted">
                    by {item.user.name || item.user.email}
                  </p>
                )}
                {item.actor && !item.user && (
                  <p className="text-xs text-brand-muted">by {item.actor.name || item.actor.email}</p>
                )}
                {(item.channel || item.relatedEntity) && (
                  <p className="text-xs text-brand-muted mt-1">
                    {[item.channel, item.relatedEntity?.name].filter(Boolean).join(' · ')}
                  </p>
                )}
                {item.metadata?.comment && (
                  <p className="text-sm text-brand-muted mt-1 italic">
                    "{item.metadata.comment}"
                  </p>
                )}
                {item.metadata?.changes && (
                  <div className="text-xs text-brand-muted mt-1">
                    <details className="cursor-pointer">
                      <summary>View changes</summary>
                      <pre className="mt-1 p-2 bg-brand-surface-muted rounded text-xs overflow-auto">
                        {JSON.stringify(item.metadata.changes, null, 2)}
                      </pre>
                    </details>
                  </div>
                )}
              </div>
              <span className="text-xs text-brand-muted whitespace-nowrap">
                {formatDate(item.createdAt)}
              </span>
            </div>
            {item.sourcePath && (
              <a href={item.sourcePath} className="inline-block mt-1 text-xs text-primary hover:underline">Open source</a>
            )}
            {!item.sourcePath && item.source && (
              <p className="mt-1 text-xs text-brand-muted">Source: {item.source.type} · {item.source.id}</p>
            )}
          </div>
        </div>
      ))}
      {hasMore && onLoadMore && (
        <button type="button" onClick={onLoadMore} disabled={isLoading} className="text-sm text-primary hover:underline disabled:opacity-50">
          {isLoading ? 'Loading…' : 'Load more'}
        </button>
      )}
    </div>
  );
}

export function TimelineCard({ items, className, ...timelineProps }: TimelineProps) {
  return (
    <div className={cn('rounded-[3px] border border-brand-border bg-brand-surface p-6', className)}>
      <h3 className="text-lg font-semibold text-brand-foreground mb-4">Activity Timeline</h3>
      <Timeline items={items} {...timelineProps} />
    </div>
  );
}
