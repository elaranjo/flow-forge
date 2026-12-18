"use client";

import { useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter, Button, Input, Label } from "@flowforge/ui";
import { trpc } from "@/lib/trpc";
import { useI18n } from "@/providers/i18n-provider";

interface RetentionDialogProps {
  tenantId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  currentPolicy?: {
    defaultRetentionDays: number;
    gdprRetentionDays: number;
    soc2RetentionDays: number;
    autoDeleteEnabled: boolean;
  };
}

export function RetentionDialog({ tenantId, open, onOpenChange, currentPolicy }: RetentionDialogProps) {
  const { t } = useI18n();
  const [defaultDays, setDefaultDays] = useState(currentPolicy?.defaultRetentionDays || 90);
  const [gdprDays, setGdprDays] = useState(currentPolicy?.gdprRetentionDays || 365);
  const [soc2Days, setSoc2Days] = useState(currentPolicy?.soc2RetentionDays || 2555);
  const utils = trpc.useUtils();
  const updatePolicy = trpc.auditLogs.updateRetentionPolicy.useMutation({
    onSuccess: () => {
      utils.auditLogs.getRetentionPolicy.invalidate();
      utils.auditLogs.getRetentionStats.invalidate();
      onOpenChange(false);
    },
  });

  const handleSave = () => {
    updatePolicy.mutate({
      tenantId,
      defaultRetentionDays: defaultDays,
      gdprRetentionDays: gdprDays,
      soc2RetentionDays: soc2Days,
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[500px]">
        <DialogHeader>
          <DialogTitle>{t("legacy.settings.audit.retention.title")}</DialogTitle>
          <DialogDescription>
            {t("legacy.settings.audit.retention.description")}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-4">
          <div className="space-y-2">
            <Label htmlFor="defaultDays">{t("legacy.settings.audit.retention.defaultDays")}</Label>
            <Input
              id="defaultDays"
              type="number"
              min="1"
              max="3650"
              value={defaultDays}
              onChange={(e) => setDefaultDays(parseInt(e.target.value) || 90)}
            />
            <p className="text-xs text-brand-muted">{t("legacy.settings.audit.retention.defaultHelp")}</p>
          </div>

          <div className="space-y-2">
            <Label htmlFor="gdprDays">{t("legacy.settings.audit.retention.gdprDays")}</Label>
            <Input
              id="gdprDays"
              type="number"
              min="1"
              max="3650"
              value={gdprDays}
              onChange={(e) => setGdprDays(parseInt(e.target.value) || 365)}
            />
            <p className="text-xs text-brand-muted">{t("legacy.settings.audit.retention.gdprHelp")}</p>
          </div>

          <div className="space-y-2">
            <Label htmlFor="soc2Days">{t("legacy.settings.audit.retention.soc2Days")}</Label>
            <Input
              id="soc2Days"
              type="number"
              min="1"
              max="3650"
              value={soc2Days}
              onChange={(e) => setSoc2Days(parseInt(e.target.value) || 2555)}
            />
            <p className="text-xs text-brand-muted">{t("legacy.settings.audit.retention.soc2Help")}</p>
          </div>

          <p className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
            {t("legacy.settings.audit.retention.approvalRequired")}
          </p>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {t("common.actions.cancel")}
          </Button>
          <Button onClick={handleSave} disabled={updatePolicy.isPending}>
            {updatePolicy.isPending ? t("common.actions.saving") : t("common.actions.save")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
