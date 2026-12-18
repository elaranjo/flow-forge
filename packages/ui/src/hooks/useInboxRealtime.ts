"use client";

// Minimal declaration so TypeScript in this UI package recognizes process.env
// without requiring Node type definitions.
declare const process: {
  env: {
    NEXT_PUBLIC_API_URL?: string;
    NODE_ENV?: 'development' | 'production' | 'test';
  };
};

import { useEffect } from "react";

export function useInboxRealtime(tenantId: string, onEvent: (evt: any) => void) {
  useEffect(() => {
    if (!tenantId || !process.env.NEXT_PUBLIC_API_URL) {
      return;
    }

    const baseUrl = process.env.NEXT_PUBLIC_API_URL.replace(/\/$/, "");
    const shouldLog = process.env.NODE_ENV === 'development';
    let attempts = 0;
    let eventSource: EventSource | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let cancelled = false;

    const connect = () => {
      if (cancelled) return;
      const url = `${baseUrl}/realtime/inbox?tenantId=${encodeURIComponent(tenantId)}`;
      eventSource = new EventSource(url);

      eventSource.onmessage = (msg) => {
        try {
          const data = JSON.parse(msg.data);
          if (shouldLog) {
            console.debug('[InboxRealtime] event', data);
          }
          onEvent(data);
        } catch (error) {
          if (shouldLog) {
            console.warn('[InboxRealtime] failed to parse event', error);
          }
        }
      };

      eventSource.onerror = (error) => {
        if (shouldLog) {
          console.warn('[InboxRealtime] connection error, scheduling retry', error);
        }

        eventSource?.close();
        attempts += 1;
        const delay = Math.min(30000, 1000 * 2 ** attempts);
        reconnectTimer = setTimeout(connect, delay);
      };
    };

    connect();

    return () => {
      cancelled = true;
      eventSource?.close();
      if (reconnectTimer) {
        clearTimeout(reconnectTimer);
      }
    };
  }, [tenantId, onEvent]);
}
