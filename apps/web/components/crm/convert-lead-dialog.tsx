"use client";

import { useEffect, useState } from "react";
import { Button, Input, Label } from "@flowforge/ui";
import { useToast } from "@flowforge/ui";
import { trpc } from "@/lib/trpc";
import { X } from "lucide-react";
import { useI18n } from "@/providers/i18n-provider";

interface ConvertLeadDialogProps {
  leadId: string;
  leadName: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess?: () => void;
}

export function ConvertLeadDialog({
  leadId,
  leadName,
  open,
  onOpenChange,
  onSuccess,
}: ConvertLeadDialogProps) {
  const { t } = useI18n();
  const { toast } = useToast();
  const [title, setTitle] = useState(leadName);
  const [value, setValue] = useState("");
  const [currencyCode, setCurrencyCode] = useState("");
  const [expectedCloseAt, setExpectedCloseAt] = useState("");
  const [forecastCategory, setForecastCategory] = useState<"PIPELINE" | "BEST_CASE" | "COMMIT">("PIPELINE");
  const [isLoading, setIsLoading] = useState(false);
  const revenueSetup = trpc.analytics.getRevenueSetup.useQuery(undefined, { enabled: open });

  useEffect(() => {
    if (revenueSetup.data?.defaultCurrencyCode && !currencyCode) {
      setCurrencyCode(revenueSetup.data.defaultCurrencyCode);
    }
  }, [currencyCode, revenueSetup.data?.defaultCurrencyCode]);

  const convertMutation = trpc.deals.convertLeadToDeal.useMutation({
    onSuccess: () => {
      toast({
        variant: "success",
        title: t("legacy.crm.convertLead.toasts.successTitle"),
        description: t("legacy.crm.convertLead.toasts.successDescription"),
      });
      setTitle(leadName);
      setValue("");
      setExpectedCloseAt("");
      setForecastCategory("PIPELINE");
      onOpenChange(false);
      onSuccess?.();
    },
    onError: (error: any) => {
      toast({
        variant: "error",
        title: t("legacy.crm.convertLead.toasts.errorTitle"),
        description: error.message || t("legacy.crm.convertLead.toasts.errorDescription"),
      });
    },
  });

  const handleConvert = async () => {
    if (!title.trim() || !value) {
      toast({
        variant: "error",
        title: t("legacy.crm.convertLead.requiredTitle"),
        description: t("legacy.crm.convertLead.requiredDescription"),
      });
      return;
    }

    setIsLoading(true);
    try {
      await convertMutation.mutateAsync({
        leadId,
        title: title.trim(),
        value,
        currencyCode: currencyCode || null,
        expectedCloseAt: expectedCloseAt ? new Date(`${expectedCloseAt}T12:00:00`) : null,
        forecastCategory,
      });
    } finally {
      setIsLoading(false);
    }
  };

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center">
      <div className="bg-brand-surface border border-brand-border rounded-[3px] shadow-lg p-6 max-w-md w-full mx-4">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-xl font-semibold text-brand-foreground">{t("legacy.crm.convertLead.title")}</h2>
          <button
            onClick={() => onOpenChange(false)}
            className="text-brand-muted hover:text-brand-foreground"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
        
        <div className="space-y-4">
          <div>
            <Label htmlFor="title">{t("legacy.crm.convertLead.dealTitle")}</Label>
            <Input
              id="title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={t("legacy.crm.convertLead.titlePlaceholder")}
            />
          </div>

          <div>
            <Label htmlFor="value">{t("legacy.crm.convertLead.valueLabel")}</Label>
            <Input
              id="value"
              type="number"
              value={value}
              onChange={(e) => setValue(e.target.value)}
              placeholder="0.00"
              step="0.0001"
              min="0"
            />
          </div>

          <div>
            <Label htmlFor="currencyCode">Moeda (ISO 4217)</Label>
            <Input id="currencyCode" value={currencyCode} onChange={(event) => setCurrencyCode(event.target.value.toUpperCase())} placeholder="BRL" maxLength={3} />
          </div>

          <div>
            <Label htmlFor="expectedCloseAt">Data prevista de fechamento</Label>
            <Input id="expectedCloseAt" type="date" value={expectedCloseAt} onChange={(event) => setExpectedCloseAt(event.target.value)} />
          </div>

          <div>
            <Label htmlFor="forecastCategory">Categoria da previsão</Label>
            <select id="forecastCategory" value={forecastCategory} onChange={(event) => setForecastCategory(event.target.value as typeof forecastCategory)} className="w-full rounded-md border bg-background px-3 py-2 text-sm">
              <option value="PIPELINE">Pipeline</option>
              <option value="BEST_CASE">Melhor cenário</option>
              <option value="COMMIT">Comprometido</option>
            </select>
          </div>
        </div>

        <div className="flex gap-2 mt-6 justify-end">
          <Button
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={isLoading}
          >
            {t("common.actions.cancel")}
          </Button>
          <Button
            onClick={handleConvert}
            disabled={isLoading}
          >
            {isLoading ? t("legacy.crm.convertLead.converting") : t("legacy.crm.convertLead.convert")}
          </Button>
        </div>
      </div>
    </div>
  );
}
