"use client";

import { useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter, Button, Input, Label } from "@flowforge/ui";
import { trpc } from "@/lib/trpc";
import { useI18n } from "@/providers/i18n-provider";

interface ComplianceReportDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

type ComplianceReportType = "SOC2" | "GDPR";

export function ComplianceReportDialog({ open, onOpenChange }: ComplianceReportDialogProps) {
  const { t } = useI18n();
  const [reportType, setReportType] = useState<ComplianceReportType>("SOC2");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");

  const generateReport = trpc.auditLogs.generateComplianceReport.useMutation({
    onSuccess: (report) => {
      const blob = new Blob([JSON.stringify(report, null, 2)], { type: "application/json" });
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `compliance-report-${reportType}-${new Date().toISOString().split("T")[0]}.json`;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);
      onOpenChange(false);
    },
  });

  const handleGenerate = () => {
    if (!startDate || !endDate) return;
    
    generateReport.mutate({
      reportType,
      startDate: new Date(startDate),
      endDate: new Date(endDate),
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[600px]">
        <DialogHeader>
          <DialogTitle>{t("legacy.settings.audit.compliance.title")}</DialogTitle>
          <DialogDescription>
            {t("legacy.settings.audit.compliance.description")}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-4">
          <div className="space-y-2">
            <Label htmlFor="reportType">{t("legacy.settings.audit.compliance.reportType")}</Label>
            <select
              id="reportType"
              value={reportType}
              onChange={(e) => setReportType(e.target.value as ComplianceReportType)}
              className="w-full rounded-[3px] border border-brand-border bg-brand-surface px-3 py-2 text-sm text-brand-foreground focus:border-brand-primary focus:outline-none focus:ring-1 focus:ring-brand-primary"
            >
              <option value="SOC2">{t("legacy.settings.audit.compliance.types.soc2")}</option>
              <option value="GDPR">{t("legacy.settings.audit.compliance.types.gdpr")}</option>
            </select>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="startDate">{t("legacy.settings.audit.compliance.startDate")}</Label>
              <Input
                id="startDate"
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="endDate">{t("legacy.settings.audit.compliance.endDate")}</Label>
              <Input
                id="endDate"
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
              />
            </div>
          </div>

          {reportType === "SOC2" ? (
            <div className="rounded-[3px] bg-brand-indigo/10 border border-brand-indigo/20 p-4">
              <h4 className="text-sm font-medium text-brand-foreground mb-2">
                {t("legacy.settings.audit.compliance.types.soc2")}
              </h4>
              <ul className="text-xs text-brand-muted space-y-1">
                <li>{t("legacy.settings.audit.compliance.items.soc2.cc61")}</li>
                <li>{t("legacy.settings.audit.compliance.items.soc2.cc81")}</li>
                <li>{t("legacy.settings.audit.compliance.items.soc2.cc73")}</li>
                <li>{t("legacy.settings.audit.compliance.items.soc2.cc67")}</li>
              </ul>
            </div>
          ) : (
            <div className="rounded-[3px] bg-brand-success-surface border border-brand-success/30 p-4">
              <h4 className="text-sm font-medium text-brand-success-foreground mb-2">
                {t("legacy.settings.audit.compliance.gdprArticles")}
              </h4>
              <ul className="text-xs text-brand-muted space-y-1">
                <li>{t("legacy.settings.audit.compliance.items.gdpr.art15")}</li>
                <li>{t("legacy.settings.audit.compliance.items.gdpr.art17")}</li>
                <li>{t("legacy.settings.audit.compliance.items.gdpr.art7")}</li>
                <li>{t("legacy.settings.audit.compliance.items.gdpr.art33")}</li>
              </ul>
            </div>
          )}

          <div className="rounded-[3px] bg-brand-surface-muted border border-brand-border p-3">
            <p className="text-xs text-brand-muted">
              {t("legacy.settings.audit.compliance.note")}
            </p>
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {t("common.actions.cancel")}
          </Button>
          <Button 
            onClick={handleGenerate} 
            disabled={generateReport.isPending || !startDate || !endDate}
          >
            {generateReport.isPending
              ? t("legacy.settings.audit.compliance.generating")
              : t("legacy.settings.audit.compliance.generate")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
