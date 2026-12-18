import React from 'react';
import { type LucideIcon } from 'lucide-react';

interface EmptyStateProps {
  icon: LucideIcon;
  title: string;
  description: string;
  action?: React.ReactNode;
}

export function EmptyState({ icon: Icon, title, description, action }: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center rounded-lg border border-brand-border bg-brand-surface px-6 py-12 text-center shadow-sm">
      <Icon className="mb-4 h-12 w-12 text-brand-muted" />
      <h3 className="mb-2 text-lg font-semibold text-brand-foreground">{title}</h3>
      <p className="mb-6 text-sm text-brand-muted">{description}</p>
      {action && <div>{action}</div>}
    </div>
  );
}