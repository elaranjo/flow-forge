"use client";

import { useEffect, useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  Button,
  Input,
  Label,
  Textarea,
  useToast,
} from "@flowforge/ui";
import { trpc } from "@/lib/trpc";
import { useI18n } from "@/providers/i18n-provider";

export interface SendEmailDialogProps {
  leadId?: string;
  dealId?: string;
  recipientEmail?: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess?: () => void;
}

export function SendEmailDialog({
  leadId,
  dealId,
  recipientEmail = "",
  open,
  onOpenChange,
  onSuccess,
}: SendEmailDialogProps) {
  const { t } = useI18n();
  const { toast } = useToast();
  const utils = trpc.useUtils();
  const [to, setTo] = useState(recipientEmail);
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [useLocalSandbox, setUseLocalSandbox] = useState(false);
  const { data: mailboxes = [] } = trpc.emailMailbox.list.useQuery();
  const localMailbox = mailboxes.find((mailbox) => mailbox.provider === "LOCAL");

  useEffect(() => {
    if (open) {
      setTo(recipientEmail);
      setSubject("");
      setBody("");
    }
  }, [open, recipientEmail]);

  useEffect(() => {
    if (localMailbox?.id) setUseLocalSandbox(true);
  }, [localMailbox?.id]);

  const sendMutation = trpc.email.send.useMutation({
    onSuccess: () => {
      toast({
        variant: "success",
        title: t("legacy.crm.sendEmail.toasts.sentTitle"),
        description: t("legacy.crm.sendEmail.toasts.sentDescription"),
      });
      utils.activity.getByEntity.invalidate();
      setTo(recipientEmail);
      setSubject("");
      setBody("");
      onOpenChange(false);
      onSuccess?.();
    },
    onError: (error: any) => {
      toast({
        variant: "error",
        title: t("legacy.crm.sendEmail.toasts.errorTitle"),
        description: error.message || t("legacy.crm.sendEmail.toasts.errorDescription"),
      });
    },
  });
  const sendLocalMutation = trpc.emailMailbox.send.useMutation({
    onSuccess: async () => {
      toast({ variant: "success", title: "Mensagem capturada na caixa local", description: "Nenhum provedor externo foi chamado." });
      await Promise.all([utils.emailMailbox.threadsForLead.invalidate(), utils.emailMailbox.threads.invalidate(), utils.activity.getByEntity.invalidate()]);
      setTo(recipientEmail); setSubject(""); setBody(""); onOpenChange(false); onSuccess?.();
    },
    onError: (error) => toast({ variant: "error", title: "Falha no envio simulado", description: error.message }),
  });

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!to.trim() || !subject.trim() || !body.trim()) {
      toast({
        variant: "error",
        title: t("legacy.crm.sendEmail.requiredTitle"),
        description: t("legacy.crm.sendEmail.requiredDescription"),
      });
      return;
    }

    setIsLoading(true);
    try {
      if (useLocalSandbox && localMailbox) {
        await sendLocalMutation.mutateAsync({ mailboxId: localMailbox.id, to: to.trim(), subject: subject.trim(), textBody: body.trim(), leadId, dealId, idempotencyKey: crypto.randomUUID() });
      } else {
        await sendMutation.mutateAsync({ to: to.trim(), subject: subject.trim(), body: body.trim(), leadId, dealId });
      }
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{t("legacy.crm.sendEmail.title")}</DialogTitle>
          <DialogDescription>
            {t("crm.leads.detail.sendEmail")}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSend} className="space-y-4">
          {localMailbox && <div className="space-y-2 rounded-md border border-brand-border p-3">
            <label className="flex items-center gap-2 text-sm font-medium"><input type="checkbox" checked={useLocalSandbox} onChange={(event) => setUseLocalSandbox(event.target.checked)} /> Usar caixa simulada local</label>
            {useLocalSandbox && <p className="text-xs text-brand-muted">A mensagem ficará em {localMailbox.email}; não será entregue ao destinatário real.</p>}
          </div>}
          <div className="space-y-2">
            <Label htmlFor="to">{t("legacy.crm.sendEmail.to")}</Label>
            <Input
              id="to"
              type="email"
              value={to}
              onChange={(e) => setTo(e.target.value)}
              placeholder={t("legacy.crm.sendEmail.toPlaceholder")}
              required
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="subject">{t("legacy.crm.sendEmail.subject")}</Label>
            <Input
              id="subject"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder={t("legacy.crm.sendEmail.subjectPlaceholder")}
              required
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="body">{t("legacy.crm.sendEmail.message")}</Label>
            <Textarea
              id="body"
              value={body}
              onChange={(e) => setBody(e.target.value)}
              placeholder={t("legacy.crm.sendEmail.messagePlaceholder")}
              rows={6}
              className="resize-none"
              required
            />
          </div>

          <div className="flex justify-end gap-3 pt-4">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={isLoading}
            >
              {t("common.actions.cancel")}
            </Button>
            <Button type="submit" disabled={isLoading}>
              {isLoading ? t("legacy.crm.sendEmail.sending") : t("legacy.crm.sendEmail.send")}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
