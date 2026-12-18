"use client";

import { useMemo } from "react";
import { useParams, useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { ArrowLeft } from "lucide-react";
import { Button, Card, CardContent, CardHeader, CardTitle, Input, Label, useToast } from "@flowforge/ui";
import { ProtectedRoute } from "@/components/auth/protected-route";
import { trpc } from "@/lib/trpc";
import { useI18n } from "@/providers/i18n-provider";

const buildUpdateDealSchema = (t: (key: string, values?: Record<string, string | number>) => string) =>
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

type UpdateDealInput = z.infer<ReturnType<typeof buildUpdateDealSchema>>;

export default function EditDealPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const { toast } = useToast();
  const id = params?.id ?? "";
  const { t } = useI18n();

  const { data: deal, isLoading } = trpc.deals.getById.useQuery({ id });
  const { data: pipelineStages = [] } = trpc.pipelines.list.useQuery();

  const updateDealSchema = useMemo(() => buildUpdateDealSchema(t), [t]);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<UpdateDealInput>({
    resolver: zodResolver(updateDealSchema),
    values: deal ? {
      title: deal.title,
      value: deal.value || undefined,
      pipelineStageId: deal.pipelineStageId || undefined,
      expectedCloseAt: deal.expectedCloseAt ? new Date(deal.expectedCloseAt).toISOString().slice(0, 10) : "",
      currencyCode: deal.currencyCode ?? "",
      forecastCategory: deal.forecastCategory ?? "PIPELINE",
    } : undefined,
  });

  const updateDeal = trpc.deals.update.useMutation({
    onSuccess: () => {
      toast({
        variant: "success",
        title: t("crm.deals.edit.successTitle"),
        description: t("crm.deals.edit.successDescription"),
      });
      router.push(`/crm/deals/${id}`);
    },
    onError: (error: any) => {
      toast({
        variant: "error",
        title: t("crm.deals.edit.errorTitle"),
        description: error.message,
      });
    },
  });

  const onSubmit = (data: UpdateDealInput) => {
    updateDeal.mutate({
      id,
      data: {
        title: data.title,
        value: data.value,
        currencyCode: data.currencyCode,
        expectedCloseAt: data.expectedCloseAt ? new Date(`${data.expectedCloseAt}T00:00:00.000Z`) : null,
        forecastCategory: data.forecastCategory,
        pipelineStageId: data.pipelineStageId || null,
      },
    });
  };

  if (isLoading) {
    return (
      <ProtectedRoute>
        <div className="flex items-center justify-center py-12">
          <p className="text-brand-muted">{t("crm.deals.edit.loading")}</p>
        </div>
      </ProtectedRoute>
    );
  }

  if (!deal) {
    return (
      <ProtectedRoute>
        <div className="space-y-4">
          <Button variant="ghost" onClick={() => router.back()}>
            <ArrowLeft className="w-4 h-4 mr-2" />
            {t("crm.deals.detail.back")}
          </Button>
          <Card>
            <CardContent className="py-12 text-center">
              <p className="text-brand-muted">{t("crm.deals.edit.notFound")}</p>
            </CardContent>
          </Card>
        </div>
      </ProtectedRoute>
    );
  }

  return (
    <ProtectedRoute>
      <div className="p-4 space-y-6">
        <div className="flex items-center gap-4">
          <Button variant="ghost" size="sm" onClick={() => router.back()}>
            <ArrowLeft className="w-4 h-4 mr-2" />
            {t("crm.deals.detail.back")}
          </Button>
          <div>
            <h1 className="text-3xl font-bold">{t("crm.deals.edit.title")}</h1>
            <p className="text-brand-muted mt-1">{t("crm.deals.edit.description")}</p>
          </div>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>{t("crm.deals.detail.information")}</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="title">
                  {t("fields.title")} {t("common.requiredIndicator")}
                </Label>
                <Input
                  id="title"
                  placeholder={t("crm.deals.form.titlePlaceholder")}
                  {...register("title")}
                />
                {errors.title && (
                  <p className="text-sm text-brand-danger">{errors.title.message}</p>
                )}
              </div>

              <div className="space-y-2">
                <Label htmlFor="value">{t("fields.value")}</Label>
                <Input
                  id="value"
                  type="number"
                  step="0.0001"
                  placeholder={t("crm.deals.form.valuePlaceholder")}
                  {...register("value")}
                />
                {errors.value && (
                  <p className="text-sm text-brand-danger">{errors.value.message}</p>
                )}
              </div>

              <div className="space-y-2">
                <Label htmlFor="currencyCode">Moeda (ISO 4217)</Label>
                <Input id="currencyCode" maxLength={3} placeholder="BRL" {...register("currencyCode", { setValueAs: (value: string) => value.toUpperCase() })} />
                {errors.currencyCode && <p className="text-sm text-brand-danger">{errors.currencyCode.message}</p>}
              </div>

              <div className="space-y-2">
                <Label htmlFor="expectedCloseAt">Previsão de fechamento</Label>
                <Input id="expectedCloseAt" type="date" {...register("expectedCloseAt")} />
              </div>

              <div className="space-y-2">
                <Label htmlFor="forecastCategory">Categoria de previsão</Label>
                <select id="forecastCategory" {...register("forecastCategory")} className="flex h-10 w-full rounded border border-brand-border bg-brand-surface px-3 py-2 text-sm">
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
                  className="flex h-10 w-full rounded-[3px] border border-brand-border bg-brand-surface text-brand-foreground px-3 py-2 text-sm ring-offset-brand-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary focus-visible:ring-offset-2"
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
                  onClick={() => router.back()}
                >
                  {t("common.actions.cancel")}
                </Button>
                <Button type="submit" disabled={updateDeal.isPending}>
                  {updateDeal.isPending ? t("crm.deals.edit.submitting") : t("crm.deals.edit.submit")}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      </div>
    </ProtectedRoute>
  );
}
