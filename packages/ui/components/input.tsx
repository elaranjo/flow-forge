'use client';

import { forwardRef, type ComponentPropsWithoutRef, type ElementRef } from 'react';

import { cn } from '../lib/utils';

export interface InputProps extends ComponentPropsWithoutRef<'input'> {
  error?: string;
}

export const Input = forwardRef<ElementRef<'input'>, InputProps>(
  ({ className, type = 'text', error, ...props }, ref) => {
    return (
      <div className="space-y-1">
        <input
          type={type}
          ref={ref}
          aria-invalid={error ? 'true' : undefined}
          className={cn(
            'flex h-10 w-full rounded-[3px] border border-brand-border bg-brand-surface px-3 py-2 text-sm text-brand-foreground shadow-sm transition-colors placeholder:text-brand-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary focus-visible:ring-offset-2 focus-visible:ring-offset-brand-surface disabled:cursor-not-allowed disabled:opacity-50',
            error && 'border-brand-danger focus-visible:ring-brand-danger',
            className,
          )}
          {...props}
        />
        {error ? <p className="text-sm text-brand-danger">{error}</p> : null}
      </div>
    );
  },
);

Input.displayName = 'Input';
