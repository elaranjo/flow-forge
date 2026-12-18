'use client';

import { Toaster as SonnerToaster } from 'sonner';
import {
  AlertCircle,
  CheckCircle2,
  AlertTriangle,
  Info,
  Loader2,
} from 'lucide-react';

export function AppToaster() {
  return (
    <SonnerToaster
      position="top-right"
      closeButton
      richColors={false}
      theme="system"
      icons={{
        error: <AlertCircle className="h-5 w-5 text-red-500 flex-shrink-0" />,
        success: <CheckCircle2 className="h-5 w-5 text-emerald-500 flex-shrink-0" />,
        warning: <AlertTriangle className="h-5 w-5 text-amber-500 flex-shrink-0" />,
        info: <Info className="h-5 w-5 text-sky-500 flex-shrink-0" />,
        loading: <Loader2 className="h-5 w-5 text-brand-primary animate-spin flex-shrink-0" />,
      }}
      toastOptions={{
        classNames: {
          toast:
            'group toast group-[.toaster]:bg-brand-surface group-[.toaster]:text-brand-foreground group-[.toaster]:border-brand-border group-[.toaster]:shadow-2xl group-[.toaster]:rounded-xl group-[.toaster]:p-4 group-[.toaster]:font-sans border text-sm flex items-start gap-3 backdrop-blur-md',
          title: 'group-[.toast]:font-semibold group-[.toast]:text-brand-foreground text-sm',
          description:
            'group-[.toast]:text-brand-muted group-[.toast]:text-xs group-[.toast]:mt-1 leading-relaxed',
          actionButton:
            'group-[.toast]:bg-brand-primary group-[.toast]:text-brand-on-primary group-[.toast]:font-medium group-[.toast]:text-xs group-[.toast]:rounded-lg group-[.toast]:px-3 group-[.toast]:py-1.5 transition-colors',
          cancelButton:
            'group-[.toast]:bg-brand-surface-highlight group-[.toast]:text-brand-muted group-[.toast]:text-xs group-[.toast]:rounded-lg group-[.toast]:px-3 group-[.toast]:py-1.5',
          closeButton:
            'group-[.toast]:bg-brand-surface group-[.toast]:text-brand-muted group-[.toast]:border-brand-border group-[.toast]:hover:text-brand-foreground group-[.toast]:hover:bg-brand-surface-highlight group-[.toast]:transition-colors',
          error:
            'group-[.toaster]:border-red-500/30 group-[.toaster]:bg-red-500/5 group-[.toaster]:text-red-600 dark:group-[.toaster]:text-red-400',
          success:
            'group-[.toaster]:border-emerald-500/30 group-[.toaster]:bg-emerald-500/5 group-[.toaster]:text-emerald-600 dark:group-[.toaster]:text-emerald-400',
          warning:
            'group-[.toaster]:border-amber-500/30 group-[.toaster]:bg-amber-500/5 group-[.toaster]:text-amber-600 dark:group-[.toaster]:text-amber-400',
          info:
            'group-[.toaster]:border-sky-500/30 group-[.toaster]:bg-sky-500/5 group-[.toaster]:text-sky-600 dark:group-[.toaster]:text-sky-400',
        },
      }}
    />
  );
}
