"use client";

import { useEffect, useMemo, useState } from "react";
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
  Input,
  Label,
  useToast,
} from "@flowforge/ui";
import { Plus } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { useI18n } from "@/providers/i18n-provider";

const buildCreateDealSchema = (t: (key: string, values?: Record<string, string | number>) => string) =>
  z.object({
    title: z.string().min(1, t("validation.required", { field: t("fields.title") })),
    value: z
      .string()
      .regex(/^\d+(?:\.\d{1,4})?$/, t("validation.positiveNumber"))
      .optional(),
    pipelineStageId: z.string().optional(),
    expectedCloseAt: z.string().optional(),
    currencyCode: z.string().regex(/^[A-Z]{3}$/, "Use um código ISO 4217, como BRL ou USD"),
    forecastCategory: z.enum(["PIPELINE", "BEST_CASE", "COMMIT"]),
  });

type CreateDealInput = z.infer<ReturnType<typeof buildCreateDealSchema>>;

export interface CreateDealDialogProps {
  companyId?: string;
  contactId?: string;
  leadId?: string;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  trigger?: React.ReactNode;
  onSuccess?: () => void;
}

export function CreateDealDialog({
  companyId,
  contactId,
  leadId,
  open: controlledOpen,
  onOpenChange: controlledOnOpenChange,
  trigger,
  onSuccess,
}: CreateDealDialogProps = {}) {
  const [uncontrolledOpen, setUncontrolledOpen] = useState(false);
  const isControlled = controlledOpen !== undefined;
  const open = isControlled ? controlledOpen : uncontrolledOpen;
  const setOpen = isControlled ? (controlledOnOpenChange ?? (() => {})) : setUncontrolledOpen;

  const { toast } = useToast();
  const utils = trpc.useUtils();
  const { t } = useI18n();
  const { data: pipelineStages = [] } = trpc.pipelines.list.useQuery();
  const { data: revenueSetup } = trpc.analytics.getRevenueSetup.useQuery();

  const createDealSchema = useMemo(() => buildCreateDealSchema(t), [t]);
  const defaultStageId = pipelineStages[0]?.id || "";

  const {
    register,
    handleSubmit,
    formState: { errors },
    reset,
    setValue,
  } = useForm<CreateDealInput>({
    resolver: zodResolver(createDealSchema),
    defaultValues: {
      pipelineStageId: defaultStageId,
      currencyCode: "",
      forecastCategory: "PIPELINE",
    },
  });

  useEffect(() => {
    if (revenueSetup?.defaultCurrencyCode) setValue("currencyCode", revenueSetup.defaultCurrencyCode);
  }, [revenueSetup?.defaultCurrencyCode, setValue]);

  const createDeal = trpc.deals.create.useMutation({
    onSuccess: () => {
      toast({
        variant: "success",
        title: t("crm.deals.create.successTitle"),
        description: t("crm.deals.create.successDescription"),
      });
      utils.deals.list.invalidate();
      utils.deals.filter.invalidate();
      if (companyId) {
        utils.companies.getById.invalidate({ id: companyId });
      }
      utils.activity.getByEntity.invalidate();
      reset();
      setOpen(false);
      onSuccess?.();
    },
    onError: (error) => {
      toast({
        variant: "error",
        title: t("crm.deals.create.errorTitle"),
        description: error.message,
      });
    },
  });

  const onSubmit = (data: CreateDealInput) => {
    createDeal.mutate({
      title: data.title,
      value: data.value || "0",
      status: 'QUALIFIED',
      pipelineStageId: data.pipelineStageId || undefined,
      expectedCloseAt: data.expectedCloseAt ? new Date(`${data.expectedCloseAt}T00:00:00.000Z`) : null,
      currencyCode: data.currencyCode,
      forecastCategory: data.forecastCategory,
      companyId: companyId || undefined,
      contactId: contactId || undefined,
      leadId: leadId || undefined,
    });
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      {trigger ? (
        <DialogTrigger asChild>{trigger}</DialogTrigger>
      ) : !isControlled ? (
        <DialogTrigger asChild>
          <Button variant="primary">
            <Plus className="w-4 h-4 mr-2" />
            {t("crm.deals.create.trigger")}
          </Button>
        </DialogTrigger>
      ) : null}
      <DialogContent className="sm:max-w-[500px]">
        <DialogHeader>
          <DialogTitle>{t("crm.deals.create.title")}</DialogTitle>
          <DialogDescription>{t("crm.deals.create.description")}</DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="title">
              {t("fields.title")} {t("common.requiredIndicator")}
            </Label>
            <Input
              id="title"
              placeholder={t("crm.deals.form.titlePlaceholder")}
              {...register("title")}
              error={errors.title?.message}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="value">{t("fields.value")}</Label>
            <Input
              id="value"
              type="number"
              step="0.01"
              placeholder={t("crm.deals.form.valuePlaceholder")}
              {...register("value")}
              error={errors.value?.message}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="currencyCode">Moeda (ISO 4217)</Label>
            <Input id="currencyCode" maxLength={3} placeholder="BRL" {...register("currencyCode", { setValueAs: (value: string) => value.toUpperCase() })} error={errors.currencyCode?.message} />
          </div>

          <div className="space-y-2">
            <Label htmlFor="expectedCloseAt">Previsão de fechamento</Label>
            <Input id="expectedCloseAt" type="date" {...register("expectedCloseAt")} />
          </div>

          <div className="space-y-2">
            <Label htmlFor="forecastCategory">Categoria de previsão</Label>
            <select id="forecastCategory" {...register("forecastCategory")} className="flex h-10 w-full rounded-md border border-brand-border bg-brand-surface px-3 py-2 text-sm">
              <option value="PIPELINE">Pipeline</option>
              <option value="BEST_CASE">Melhor cenário</option>
              <option value="COMMIT">Commit</option>
            </select>
          </div>

          <div className="space-y-2">
            <Label htmlFor="pipelineStageId">{t("crm.deals.detail.stage")}</Label>
            <select
              id="pipelineStageId"
              {...register("pipelineStageId")}
              className="flex h-10 w-full rounded-md border border-brand-border bg-brand-surface text-brand-foreground px-3 py-2 text-sm ring-offset-brand-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary focus-visible:ring-offset-2"
            >
              <option value="">{t("crm.deals.form.selectStage")}</option>
              {pipelineStages.map((stage) => (
                <option key={stage.id} value={stage.id}>
                  {stage.name}
                </option>
              ))}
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
            <Button type="submit" disabled={createDeal.isPending}>
              {createDeal.isPending ? t("crm.deals.create.submitting") : t("crm.deals.create.submit")}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
