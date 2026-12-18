'use client';

import * as React from 'react';

import type { ToastContextValue, ToastOptions } from '../components/toast';
import { ToastContext } from '../components/toast';

export function useToast(): ToastContextValue {
  const context = React.useContext(ToastContext);

  if (!context) {
    throw new Error('useToast must be used within a ToastProvider');
  }

  return context;
}

/**
 * Imperative helper to show toast notifications outside React components.
 * The `registerToastHandlers` function should be used by ToastProvider to keep
 * references in sync.
 */
export type ToastHandlerRef = {
  toast: ToastContextValue['toast'];
  dismiss: ToastContextValue['dismiss'];
};

let handlerRef: ToastHandlerRef | null = null;

export function registerToastHandlers(ref: ToastHandlerRef | null) {
  handlerRef = ref;
}

export function toast(options: ToastOptions): string {
  if (!handlerRef) {
    throw new Error('Toast provider is not mounted. Wrap your app with <ToastProvider>.');
  }

  return handlerRef.toast(options);
}

export function dismiss(toastId?: string) {
  handlerRef?.dismiss(toastId);
}
