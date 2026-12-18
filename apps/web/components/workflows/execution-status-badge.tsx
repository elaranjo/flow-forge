'use client';

import { Badge } from '@flowforge/ui';
import { CheckCircle2, XCircle, Clock, Loader2, Ban } from 'lucide-react';
import { useI18n } from '@/providers/i18n-provider';

type ExecutionStatus = 'QUEUED' | 'PENDING' | 'RUNNING' | 'COMPLETED' | 'FAILED' | 'CANCELLED';

interface ExecutionStatusBadgeProps {
  status: ExecutionStatus;
  className?: string;
}

export function ExecutionStatusBadge({ status, className }: ExecutionStatusBadgeProps) {
  const { t } = useI18n();
  const config = {
    QUEUED: {
      label: t('workflows.executions.statusLabels.QUEUED'),
      icon: Clock,
      className: 'bg-amber-500/10 text-amber-700 border-amber-500/20',
    },
    PENDING: {
      label: t('workflows.executions.statusLabels.PENDING'),
      icon: Clock,
      className: 'bg-brand-surface text-brand-foreground border-brand-border',
    },
    RUNNING: {
      label: t('workflows.executions.statusLabels.RUNNING'),
      icon: Loader2,
      className: 'bg-blue-500/10 text-blue-600 border-blue-500/20',
    },
    COMPLETED: {
      label: t('workflows.executions.statusLabels.COMPLETED'),
      icon: CheckCircle2,
      className: 'bg-brand-success/10 text-brand-success border-brand-success/20',
    },
    FAILED: {
      label: t('workflows.executions.statusLabels.FAILED'),
      icon: XCircle,
      className: 'bg-brand-danger/10 text-brand-danger border-brand-danger/20',
    },
    CANCELLED: {
      label: t('workflows.executions.statusLabels.CANCELLED'),
      icon: Ban,
      className: 'bg-gray-500/10 text-gray-600 border-gray-500/20',
    },
  } as const;

  const { label, icon: Icon, className: statusClassName } = config[status];

  return (
    <Badge variant="outline" className={`${statusClassName} ${className || ''}`}>
      <Icon className={`mr-1 h-3 w-3 ${status === 'RUNNING' ? 'animate-spin' : ''}`} />
      {label}
    </Badge>
  );
}

interface NodeStatusBadgeProps {
  status: 'started' | 'completed' | 'failed';
  className?: string;
}

export function NodeStatusBadge({ status, className }: NodeStatusBadgeProps) {
  const { t } = useI18n();
  const config = {
    started: {
      label: t('workflows.executions.nodeStatus.started'),
      icon: Loader2,
      className: 'bg-blue-500/10 text-blue-600 border-blue-500/20',
    },
    completed: {
      label: t('workflows.executions.nodeStatus.completed'),
      icon: CheckCircle2,
      className: 'bg-brand-success/10 text-brand-success border-brand-success/20',
    },
    failed: {
      label: t('workflows.executions.nodeStatus.failed'),
      icon: XCircle,
      className: 'bg-brand-danger/10 text-brand-danger border-brand-danger/20',
    },
  } as const;

  const { label, icon: Icon, className: statusClassName } = config[status];

  return (
    <Badge variant="outline" className={`${statusClassName} ${className || ''}`}>
      <Icon className={`mr-1 h-3 w-3 ${status === 'started' ? 'animate-spin' : ''}`} />
      {label}
    </Badge>
  );
}
