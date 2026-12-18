"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  Button,
  Label,
  Input,
  useToast,
} from "@flowforge/ui";
import { trpc } from "@/lib/trpc";
import { useI18n } from "@/providers/i18n-provider";
import { ArrowRight } from "lucide-react";

const convertLeadSchema = z.object({
  title: z.string().min(1, "Title is required"),
  value: z.string().regex(/^\d+(?:\.\d{1,4})?$/, "Use até quatro casas decimais").optional(),
  expectedCloseAt: z.string().optional(),
  currencyCode: z.string().regex(/^[A-Z]{3}$/, "Use um código ISO 4217, como BRL ou USD"),
  forecastCategory: z.enum(["PIPELINE", "BEST_CASE", "COMMIT"]),
});

type ConvertLeadFormData = z.infer<typeof convertLeadSchema>;

export interface ConvertLeadToDealDialogProps {
  leadId: string;
  leadName: string;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  trigger?: React.ReactNode;
  onSuccess?: () => void;
}

export function ConvertLeadToDealDialog({
  leadId,
  leadName,
  open: controlledOpen,
  onOpenChange: controlledOnOpenChange,
  trigger,
  onSuccess,
}: ConvertLeadToDealDialogProps) {
  const [uncontrolledOpen, setUncontrolledOpen] = useState(false);
  const isControlled = controlledOpen !== undefined;
  const open = isControlled ? controlledOpen : uncontrolledOpen;
  const setOpen = isControlled ? (controlledOnOpenChange ?? (() => {})) : setUncontrolledOpen;
  const { toast } = useToast();
  const router = useRouter();
  const { t } = useI18n();
  const utils = trpc.useUtils();
  const { data: revenueSetup } = trpc.analytics.getRevenueSetup.useQuery();

  const {
    register,
    handleSubmit,
    formState: { errors },
    reset,
    setValue,
  } = useForm<ConvertLeadFormData>({
    resolver: zodResolver(convertLeadSchema) as any,
    defaultValues: {
      title: `Deal - ${leadName}`,
      value: "0",
      currencyCode: "",
      forecastCategory: "PIPELINE",
    },
  });

  useEffect(() => {
    if (revenueSetup?.defaultCurrencyCode) setValue("currencyCode", revenueSetup.defaultCurrencyCode);
  }, [revenueSetup?.defaultCurrencyCode, setValue]);

  const convertMutation = trpc.leads.convertToDeal.useMutation({
    onSuccess: (data) => {
      toast({
        variant: "success",
        title: t("crm.leads.convert.success"),
        description: t("crm.leads.convert.successDescription"),
      });
      utils.leads.filter.invalidate();
      utils.leads.list.invalidate();
      setOpen(false);
      reset();
      if (onSuccess) {
        onSuccess();
      }
      router.push(`/crm/deals/${data.deal.id}`);
    },
    onError: (error: any) => {
      toast({
        variant: "error",
        title: t("crm.leads.convert.error"),
        description: error.message,
      });
    },
  });

  const onSubmit = (data: ConvertLeadFormData) => {
    convertMutation.mutate({
      leadId,
      title: data.title,
      value: data.value,
      expectedCloseAt: data.expectedCloseAt ? new Date(`${data.expectedCloseAt}T00:00:00.000Z`) : null,
      currencyCode: data.currencyCode,
      forecastCategory: data.forecastCategory,
    });
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      {trigger ? (
        <DialogTrigger asChild>{trigger}</DialogTrigger>
      ) : !isControlled ? (
        <DialogTrigger asChild>
          <Button variant="outline" size="sm">
            <ArrowRight className="w-4 h-4 mr-2" />
            {t("crm.leads.convert.button")}
          </Button>
        </DialogTrigger>
      ) : null}
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("crm.leads.convert.title")}</DialogTitle>
          <DialogDescription>
            {t("crm.leads.convert.description")}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit(onSubmit as any)} className="space-y-4">
          <div>
            <Label htmlFor="title">{t("crm.deals.fields.title")}</Label>
            <Input
              id="title"
              {...register("title")}
              placeholder={t("crm.deals.fields.titlePlaceholder")}
            />
            {errors.title && (
              <p className="text-sm text-red-600 mt-1">{errors.title.message}</p>
            )}
          </div>

          <div>
            <Label htmlFor="value">{t("crm.deals.fields.value")}</Label>
            <Input
              id="value"
              type="number"
              step="0.0001"
              {...register("value")}
              placeholder="0.00"
            />
            {errors.value && (
              <p className="text-sm text-red-600 mt-1">{errors.value.message}</p>
            )}
          </div>

          <div>
            <Label htmlFor="currencyCode">Moeda (ISO 4217)</Label>
            <Input id="currencyCode" maxLength={3} placeholder="BRL" {...register("currencyCode", { setValueAs: (value: string) => value.toUpperCase() })} />
            {errors.currencyCode && <p className="mt-1 text-sm text-red-600">{errors.currencyCode.message}</p>}
          </div>

          <div>
            <Label htmlFor="expectedCloseAt">Previsão de fechamento</Label>
            <Input id="expectedCloseAt" type="date" {...register("expectedCloseAt")} />
          </div>

          <div>
            <Label htmlFor="forecastCategory">Categoria de previsão</Label>
            <select id="forecastCategory" {...register("forecastCategory")} className="h-10 w-full rounded border border-brand-border bg-brand-surface px-3 text-sm">
              <option value="PIPELINE">Pipeline</option>
              <option value="BEST_CASE">Melhor cenário</option>
              <option value="COMMIT">Commit</option>
            </select>
          </div>

          <div className="flex justify-end gap-3 pt-4">
            <Button
              type="button"
              variant="outline"
              onClick={() => setOpen(false)}
            >
              {t("common.actions.cancel")}
            </Button>
            <Button type="submit" disabled={convertMutation.isPending}>
              {convertMutation.isPending
                ? t("common.actions.converting")
                : t("crm.leads.convert.confirm")}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
