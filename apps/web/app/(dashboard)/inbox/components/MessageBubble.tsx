'use client';

import { useI18n } from '@/providers/i18n-provider';

interface MessageBubbleProps {
  sender: 'VISITOR' | 'AGENT' | 'SYSTEM';
  content: string | null;
  createdAt: string;
  deliveryStatus?: 'SENDING' | 'SENT' | 'FAILED' | 'UNKNOWN';
}

function formatTime(value: string): string {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return '';
  }

  return date.toLocaleTimeString(undefined, {
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function MessageBubble({ sender, content, createdAt, deliveryStatus }: MessageBubbleProps) {
  const { locale } = useI18n();
  if (sender === 'SYSTEM') {
    return (
      <div className="my-2 flex justify-center">
        <div className="rounded-full bg-brand-surface-muted px-3 py-1 text-xs text-brand-muted">
          {content}
        </div>
      </div>
    );
  }

  const isVisitor = sender === 'VISITOR';
  const alignment = isVisitor ? 'justify-start' : 'justify-end';
  const bubbleColor = isVisitor
    ? 'bg-gray-200 text-gray-900 dark:bg-gray-700 dark:text-gray-50'
    : 'bg-blue-600 text-white';
  const deliveryLabel = deliveryStatus === 'UNKNOWN'
    ? (locale.startsWith('pt') ? 'Confirmação pendente — não reenvie' : 'Confirmation pending — do not resend')
    : deliveryStatus === 'FAILED'
      ? (locale.startsWith('pt') ? 'Envio rejeitado' : 'Send rejected')
      : deliveryStatus === 'SENDING'
        ? (locale.startsWith('pt') ? 'Enviando' : 'Sending')
        : deliveryStatus === 'SENT'
          ? (locale.startsWith('pt') ? 'Aceito pelo provedor' : 'Accepted by provider')
          : null;

  return (
    <div className={`my-1 flex ${alignment}`}>
      <div className="max-w-[75%] space-y-1">
        <div className={`inline-block rounded-lg px-3 py-2 text-sm ${bubbleColor}`}>
          {content}
        </div>
        <div className="text-right text-[10px] text-brand-muted">
          {formatTime(createdAt)}
        </div>
        {deliveryLabel && sender === 'AGENT' && <div className={`text-right text-[10px] ${deliveryStatus === 'FAILED' ? 'text-red-600' : deliveryStatus === 'UNKNOWN' ? 'text-amber-600' : 'text-brand-muted'}`}>{deliveryLabel}</div>}
      </div>
    </div>
  );
}
