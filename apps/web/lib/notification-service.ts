import { toast } from 'sonner';
import { parseApiError } from './error-parser';

export interface NotifyOptions {
  id?: string | number;
  title?: string;
  description?: string;
  duration?: number;
  action?: {
    label: string;
    onClick: () => void;
  };
  cancel?: {
    label: string;
    onClick?: () => void;
  };
  onDismiss?: () => void;
  onAutoClose?: () => void;
}

// Deduplication window in milliseconds to prevent toast spamming
const DEDUPE_WINDOW_MS = 2000;
const recentToastTimestamps = new Map<string, number>();

function isDuplicate(key: string): boolean {
  const now = Date.now();
  const lastTime = recentToastTimestamps.get(key);
  if (lastTime && now - lastTime < DEDUPE_WINDOW_MS) {
    return true;
  }
  recentToastTimestamps.set(key, now);
  // Clean up old entries
  if (recentToastTimestamps.size > 100) {
    for (const [k, timestamp] of recentToastTimestamps.entries()) {
      if (now - timestamp > DEDUPE_WINDOW_MS) {
        recentToastTimestamps.delete(k);
      }
    }
  }
  return false;
}

export const notify = {
  /**
   * Notifies an error with intelligent message extraction and deduplication.
   */
  error: (error: unknown | string, options?: NotifyOptions): string | number => {
    const parsed = parseApiError(error);
    const title = options?.title || parsed.title;
    const description = options?.description || parsed.description;

    const dedupeKey = `error:${title}:${description}`;
    if (isDuplicate(dedupeKey)) {
      return '';
    }

    return toast.error(title, {
      id: options?.id,
      description,
      duration: options?.duration ?? 5000,
      action: options?.action
        ? {
            label: options.action.label,
            onClick: options.action.onClick,
          }
        : undefined,
      cancel: options?.cancel
        ? {
            label: options.cancel.label,
            onClick: options.cancel.onClick ?? (() => {}),
          }
        : undefined,
      onDismiss: options?.onDismiss,
      onAutoClose: options?.onAutoClose,
    });
  },

  /**
   * Notifies a success event.
   */
  success: (message: string, options?: NotifyOptions): string | number => {
    return toast.success(options?.title || message, {
      id: options?.id,
      description: options?.title ? message : options?.description,
      duration: options?.duration ?? 4000,
      action: options?.action
        ? {
            label: options.action.label,
            onClick: options.action.onClick,
          }
        : undefined,
      onDismiss: options?.onDismiss,
      onAutoClose: options?.onAutoClose,
    });
  },

  /**
   * Notifies a warning event.
   */
  warning: (message: string, options?: NotifyOptions): string | number => {
    return toast.warning(options?.title || message, {
      id: options?.id,
      description: options?.title ? message : options?.description,
      duration: options?.duration ?? 5000,
      action: options?.action
        ? {
            label: options.action.label,
            onClick: options.action.onClick,
          }
        : undefined,
    });
  },

  /**
   * Notifies an informational event.
   */
  info: (message: string, options?: NotifyOptions): string | number => {
    return toast.info(options?.title || message, {
      id: options?.id,
      description: options?.title ? message : options?.description,
      duration: options?.duration ?? 4000,
      action: options?.action
        ? {
            label: options.action.label,
            onClick: options.action.onClick,
          }
        : undefined,
    });
  },

  /**
   * Wraps a promise with automated loading, success, and parsed error toasts.
   */
  promise: <T>(
    promise: Promise<T>,
    data: {
      loading: string;
      success: string | ((data: T) => string);
      error: string | ((error: any) => string);
    }
  ): Promise<T> => {
    return toast.promise(promise, {
      loading: data.loading,
      success: data.success,
      error: (err) => {
        if (typeof data.error === 'function') {
          return data.error(err);
        }
        if (data.error) {
          return data.error;
        }
        const parsed = parseApiError(err);
        return `${parsed.title}: ${parsed.description}`;
      },
    }) as any;
  },

  /**
   * Dismisses a specific toast or all toasts.
   */
  dismiss: (id?: string | number): void => {
    toast.dismiss(id);
  },
};
