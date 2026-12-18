import * as React from 'react';
import { cn } from '../lib/utils';

export interface BadgeProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?:
    | 'default'
    | 'secondary'
    | 'success'
    | 'destructive'
    | 'outline'
    | 'indigo'
    | 'magenta'
    | 'cyan'
    | 'warning';
}

const Badge = React.forwardRef<HTMLDivElement, BadgeProps>(
  ({ className, variant = 'default', ...props }, ref) => {
    return (
      <div
        ref={ref}
        className={cn(
          'inline-flex items-center rounded-[2px] border px-2 py-0.5 font-mono text-[11px] font-medium uppercase tracking-[0.08em] transition-colors focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2',
          {
            'border-transparent bg-brand-primary text-brand-on-primary hover:bg-brand-primary/80':
              variant === 'default',
            'border-transparent bg-brand-surface-muted text-brand-foreground hover:bg-brand-surface-highlight':
              variant === 'secondary',
            'border-brand-primary/30 bg-brand-primary/10 text-brand-primary':
              variant === 'cyan',
            'border-brand-secondary/30 bg-brand-secondary/15 text-brand-secondary':
              variant === 'indigo',
            'border-brand-accent/30 bg-brand-accent-surface text-brand-accent-foreground':
              variant === 'magenta',
            'border-brand-success/30 bg-brand-success-surface text-brand-success-foreground':
              variant === 'success',
            'border-brand-warning/30 bg-brand-warning-surface text-brand-warning-foreground':
              variant === 'warning',
            'border-brand-danger/30 bg-brand-danger-surface text-brand-danger-foreground':
              variant === 'destructive',
            'border-brand-border text-brand-foreground': variant === 'outline',
          },
          className,
        )}
        {...props}
      />
    );
  },
);

Badge.displayName = 'Badge';

export { Badge };
