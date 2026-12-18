'use client';

import { useState, useRef, type KeyboardEvent, type FormEvent } from 'react';
import { Button, Textarea, useToast } from '@flowforge/ui';
import { Send } from 'lucide-react';
import { trpc } from '@/lib/trpc';
import { useI18n } from '@/providers/i18n-provider';

interface ChatInputProps {
  conversationId: string;
}

export function ChatInput({ conversationId }: ChatInputProps) {
  const [value, setValue] = useState('');
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const attemptRef = useRef<{ content: string; idempotencyKey: string } | null>(null);
  const { t } = useI18n();
  const { toast } = useToast();

  const utils = trpc.useUtils();
  const sendMessage = trpc.inbox.sendMessage.useMutation({
    onSuccess: async (result) => {
      await utils.inbox.getMessages.invalidate();
      if (result.deliveryStatus === undefined || result.deliveryStatus === 'SENT') {
        attemptRef.current = null;
        setValue('');
        setTimeout(() => textareaRef.current?.focus(), 0);
      } else if (result.deliveryStatus === 'UNKNOWN') {
        toast({ title: t('inbox.realtime.panel.toasts.sendError'), description: 'O provedor ainda não confirmou o envio. Esta tentativa não será reenviada automaticamente.', variant: 'info' });
      } else {
        attemptRef.current = null;
        toast({ title: t('inbox.realtime.panel.toasts.sendError'), description: 'O provedor rejeitou a mensagem. Corrija o problema antes de tentar novamente.', variant: 'error' });
      }
    },
    onError: (error) => {
      toast({
        title: t('inbox.realtime.panel.toasts.sendError'),
        description: error.message,
        variant: 'error',
      });
    },
  });

  const submit = () => {
    const text = value.trim();
    if (!text || !conversationId) return;

    if (!attemptRef.current || attemptRef.current.content !== text) {
      attemptRef.current = { content: text, idempotencyKey: `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}` };
    }

    sendMessage.mutate({
      conversationId,
      content: text,
      idempotencyKey: attemptRef.current.idempotencyKey,
    });
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      submit();
    }
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    submit();
  };

  return (
    <form onSubmit={handleSubmit} className="flex items-end gap-2">
      <div className="flex-1">
        <Textarea
          ref={textareaRef}
          rows={2}
          className="min-h-[60px] max-h-[160px] resize-none"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder={t('inbox.input.placeholder')}
          disabled={sendMessage.isPending}
        />
      </div>
      <Button
        size="icon"
        variant="primary"
        disabled={!value.trim() || sendMessage.isPending}
        className="h-10 w-10 flex-shrink-0"
      >
        <Send className="h-4 w-4" />
      </Button>
    </form>
  );
}
