'use client';

import * as React from 'react';
import { cn } from '../lib/utils';

export type AlertVariant = 'info' | 'success' | 'warning' | 'danger';

const variantClasses: Record<AlertVariant, string> = {
  info: 'border-brand-border bg-brand-surface-muted text-brand-foreground [&>svg]:text-brand-primary',
  success:
    'border-brand-success/20 bg-brand-success-surface text-brand-success-foreground [&>svg]:text-brand-success',
  warning:
    'border-brand-warning/20 bg-brand-warning-surface text-brand-warning-foreground [&>svg]:text-brand-warning',
  danger:
    'border-brand-danger/20 bg-brand-danger-surface text-brand-danger-foreground [&>svg]:text-brand-danger',
};

export interface AlertProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: AlertVariant;
}

export function Alert({ className, variant = 'info', ...props }: AlertProps) {
  return (
    <div
      role="alert"
      className={cn(
        'flex gap-3 rounded-[3px] border px-4 py-3 text-sm shadow-sm',
        'items-start',
        variantClasses[variant],
        className,
      )}
      {...props}
    />
  );
}

export function AlertTitle({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('mb-0.5 font-semibold', className)} {...props} />;
}

export function AlertDescription({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('text-xs leading-relaxed opacity-90', className)} {...props} />;
}
