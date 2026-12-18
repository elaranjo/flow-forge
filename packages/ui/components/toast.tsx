'use client';

import * as React from 'react';
import * as ToastPrimitives from '@radix-ui/react-toast';
import { X } from 'lucide-react';

import { cn } from '../lib/utils';
import { registerToastHandlers } from '../hooks/use-toast';

export type ToastVariant =
  | 'default'
  | 'destructive'
  | 'success'
  | 'error'
  | 'warning'
  | 'info';

export interface ToastOptions {
  id?: string;
  title?: React.ReactNode;
  description?: React.ReactNode;
  action?: React.ReactNode;
  variant?: ToastVariant;
  duration?: number;
}

export interface ToastContextValue {
  toast: (options: ToastOptions) => string;
  dismiss: (toastId?: string) => void;
}

export const ToastContext = React.createContext<ToastContextValue | undefined>(undefined);

interface ToastProviderProps
  extends Omit<React.ComponentPropsWithoutRef<typeof ToastPrimitives.Provider>, 'duration'> {
  children: React.ReactNode;
  duration?: number;
}

interface ToastRecord extends ToastOptions {
  id: string;
}

const DEFAULT_DURATION = 4000;

function generateId() {
  return Math.random().toString(36).slice(2, 10);
}

export function ToastProvider({
  children,
  duration = DEFAULT_DURATION,
  ...providerProps
}: ToastProviderProps) {
  const [toasts, setToasts] = React.useState<ToastRecord[]>([]);

  const dismiss = React.useCallback((toastId?: string) => {
    if (!toastId) {
      setToasts((current: ToastRecord[]) => current.slice(1));
      return;
    }
    setToasts((current: ToastRecord[]) => current.filter((toast) => toast.id !== toastId));
  }, []);

  const toast = React.useCallback(
    (options: ToastOptions) => {
      const id = options.id ?? generateId();
      setToasts((current: ToastRecord[]) => {
        const withoutExisting = current.filter((toast) => toast.id !== id);
        const nextRecord: ToastRecord = {
          ...options,
          id,
          duration: options.duration ?? duration,
        };
        return [...withoutExisting, nextRecord];
      });
      return id;
    },
    [duration],
  );

  const contextValue = React.useMemo<ToastContextValue>(() => ({ toast, dismiss }), [toast, dismiss]);

  React.useEffect(() => {
    const handler = { toast, dismiss };
    registerToastHandlers(handler);
    return () => {
      registerToastHandlers(null);
    };
  }, [toast, dismiss]);

  return (
    <ToastContext.Provider value={contextValue}>
      {children}
      <ToastPrimitives.Provider duration={duration} {...providerProps}>
        {toasts.map((toastRecord: ToastRecord) => (
          <ToastPrimitives.Root
            key={toastRecord.id}
            duration={toastRecord.duration}
            open
            onOpenChange={(open: boolean) => {
              if (!open) {
                dismiss(toastRecord.id);
              }
            }}
            className={cn(
              'z-50 grid w-full max-w-sm translate-y-0 gap-2 rounded-[3px] border p-4 shadow-lg transition-all data-[swipe=cancel]:translate-y-0 data-[swipe=end]:translate-x-full data-[swipe=move]:translate-x-[var(--radix-toast-swipe-move-x)] data-[state=closed]:animate-out data-[state=closed]:fade-out-80 data-[state=open]:animate-in data-[state=open]:slide-in-from-top-full data-[state=open]:sm:slide-in-from-right-full',
              toastRecord.variant === 'destructive' || toastRecord.variant === 'error'
                ? 'border-brand-danger/30 bg-brand-danger-surface text-brand-danger-foreground'
                : toastRecord.variant === 'success'
                  ? 'border-brand-success/30 bg-brand-success-surface text-brand-success-foreground'
                  : toastRecord.variant === 'warning'
                    ? 'border-brand-warning/30 bg-brand-warning-surface text-brand-warning-foreground'
                    : toastRecord.variant === 'info'
                      ? 'border-brand-primary/30 bg-brand-primary/10 text-brand-primary'
                      : 'border-brand-border bg-brand-surface text-brand-foreground',
            )}
          >
            <div className="grid gap-1">
              {toastRecord.title ? (
                <ToastPrimitives.Title className="text-sm font-semibold">
                  {toastRecord.title}
                </ToastPrimitives.Title>
              ) : null}
              {toastRecord.description ? (
                <ToastPrimitives.Description className="text-sm text-brand-muted">
                  {toastRecord.description}
                </ToastPrimitives.Description>
              ) : null}
            </div>

            {toastRecord.action}

            <ToastPrimitives.Close
              className="absolute right-3 top-3 rounded-[2px] p-1 text-brand-muted transition hover:text-brand-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary"
              aria-label="Fechar alerta"
            >
              <X className="h-4 w-4" />
            </ToastPrimitives.Close>
          </ToastPrimitives.Root>
        ))}
        <ToastPrimitives.Viewport className="fixed bottom-4 right-4 z-[100] flex max-h-screen w-full flex-col gap-3 p-4 sm:max-w-sm" />
      </ToastPrimitives.Provider>
    </ToastContext.Provider>
  );
}
