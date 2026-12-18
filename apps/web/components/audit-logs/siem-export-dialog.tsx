"use client";

import { useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter, Button, Label } from "@flowforge/ui";
import { trpc } from "@/lib/trpc";
import { useI18n } from "@/providers/i18n-provider";

interface SIEMExportDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

type SIEMFormat = "splunk" | "datadog" | "cef" | "leef" | "json";

export function SIEMExportDialog({ open, onOpenChange }: SIEMExportDialogProps) {
  const { t } = useI18n();
  const [format, setFormat] = useState<SIEMFormat>("json");

  const exportToSIEM = trpc.auditLogs.exportToSIEM.useMutation({
    onSuccess: (data) => {
      const blob = new Blob([data], { type: "text/plain" });
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `audit-logs-${format}-${new Date().toISOString().split("T")[0]}.txt`;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);
      onOpenChange(false);
    },
  });

  const handleExport = () => {
    exportToSIEM.mutate({ format });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[500px]">
        <DialogHeader>
          <DialogTitle>{t("legacy.settings.audit.siem.title")}</DialogTitle>
          <DialogDescription>
            {t("legacy.settings.audit.siem.description")}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-4">
          <div className="space-y-2">
            <Label htmlFor="format">{t("legacy.settings.audit.siem.formatLabel")}</Label>
            <select
              id="format"
              value={format}
              onChange={(e) => setFormat(e.target.value as SIEMFormat)}
              className="w-full rounded-[3px] border border-brand-border bg-brand-surface px-3 py-2 text-sm text-brand-foreground focus:border-brand-primary focus:outline-none focus:ring-1 focus:ring-brand-primary"
            >
              <option value="json">{t("legacy.settings.audit.siem.formats.json")}</option>
              <option value="splunk">{t("legacy.settings.audit.siem.formats.splunk")}</option>
              <option value="datadog">{t("legacy.settings.audit.siem.formats.datadog")}</option>
              <option value="cef">{t("legacy.settings.audit.siem.formats.cef")}</option>
              <option value="leef">{t("legacy.settings.audit.siem.formats.leef")}</option>
            </select>
          </div>

          <div className="rounded-[3px] bg-brand-surface-muted border border-brand-border p-4">
            <h4 className="text-sm font-medium text-brand-foreground mb-2">{t("legacy.settings.audit.siem.aboutFormats")}</h4>
            <ul className="text-xs text-brand-muted space-y-1">
              <li>{t("legacy.settings.audit.siem.items.json")}</li>
              <li>{t("legacy.settings.audit.siem.items.splunk")}</li>
              <li>{t("legacy.settings.audit.siem.items.datadog")}</li>
              <li>{t("legacy.settings.audit.siem.items.cef")}</li>
              <li>{t("legacy.settings.audit.siem.items.leef")}</li>
            </ul>
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {t("common.actions.cancel")}
          </Button>
          <Button onClick={handleExport} disabled={exportToSIEM.isPending}>
            {exportToSIEM.isPending
              ? t("legacy.settings.audit.siem.exporting")
              : t("legacy.settings.audit.siem.export")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
