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

const buildUpdateLeadSchema = (t: (key: string, values?: Record<string, string | number>) => string) =>
  z.object({
    name: z.string().min(1, t("validation.required", { field: t("fields.name") })),
    email: z
      .string()
      .email(t("validation.email"))
      .optional()
      .or(z.literal("")),
    company: z.string().optional(),
    status: z.enum(["NEW", "IN_PROGRESS", "CONVERTED", "ARCHIVED", "REJECTED"]),
  });

type UpdateLeadInput = z.infer<ReturnType<typeof buildUpdateLeadSchema>>;

export default function EditLeadPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const { toast } = useToast();
  const id = params?.id ?? "";
  const { t } = useI18n();

  // Fetch lead data
  const { data: lead, isLoading } = trpc.leads.getById.useQuery({ id });

  const updateLeadSchema = useMemo(() => buildUpdateLeadSchema(t), [t]);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<UpdateLeadInput>({
    resolver: zodResolver(updateLeadSchema),
    values: lead ? {
      name: lead.name,
      email: lead.email || "",
      company: lead.company || "",
      status: lead.status,
    } : undefined,
  });

  const updateLead = trpc.leads.update.useMutation({
    onSuccess: () => {
      toast({
        variant: "success",
        title: t("crm.leads.edit.successTitle"),
        description: t("crm.leads.edit.successDescription"),
      });
      router.push(`/crm/leads/${id}`);
    },
    onError: (error: any) => {
      toast({
        variant: "error",
        title: t("crm.leads.edit.errorTitle"),
        description: error.message,
      });
    },
  });

  const onSubmit = (data: UpdateLeadInput) => {
    updateLead.mutate({
      id,
      data: {
        name: data.name,
        email: data.email || undefined,
        company: data.company || undefined,
        status: data.status,
      },
    });
  };

  if (isLoading) {
    return (
      <ProtectedRoute>
        <div className="flex items-center justify-center py-12">
          <p className="text-brand-muted">{t("crm.leads.edit.loading")}</p>
        </div>
      </ProtectedRoute>
    );
  }

  if (!lead) {
    return (
      <ProtectedRoute>
        <div className="p-4 space-y-4">
          <Button variant="ghost" onClick={() => router.back()}>
            <ArrowLeft className="w-4 h-4 mr-2" />
            {t("crm.leads.detail.back")}
          </Button>
          <Card>
            <CardContent className="py-12 text-center">
              <p className="text-brand-muted">{t("crm.leads.edit.notFound")}</p>
            </CardContent>
          </Card>
        </div>
      </ProtectedRoute>
    );
  }

  return (
    <ProtectedRoute>
      <div className="p-4 space-y-6">
        {/* Header */}
        <div className="flex items-center gap-4">
          <Button variant="ghost" size="sm" onClick={() => router.back()}>
            <ArrowLeft className="w-4 h-4 mr-2" />
            {t("crm.leads.detail.back")}
          </Button>
          <div>
            <h1 className="text-3xl font-bold">{t("crm.leads.edit.title")}</h1>
            <p className="text-brand-muted mt-1">{t("crm.leads.edit.description")}</p>
          </div>
        </div>

        {/* Form */}
        <Card>
          <CardHeader>
            <CardTitle>{t("crm.leads.detail.contactInformation")}</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="name">
                  {t("fields.name")} {t("common.requiredIndicator")}
                </Label>
                <Input
                  id="name"
                  placeholder={t("crm.leads.form.namePlaceholder")}
                  {...register("name")}
                />
                {errors.name && (
                  <p className="text-sm text-brand-danger">{errors.name.message}</p>
                )}
              </div>

              <div className="space-y-2">
                <Label htmlFor="email">{t("fields.email")}</Label>
                <Input
                  id="email"
                  type="email"
                  placeholder={t("crm.leads.form.emailPlaceholder")}
                  {...register("email")}
                />
                {errors.email && (
                  <p className="text-sm text-brand-danger">{errors.email.message}</p>
                )}
              </div>

              <div className="space-y-2">
                <Label htmlFor="company">{t("fields.company")}</Label>
                <Input
                  id="company"
                  placeholder={t("crm.leads.form.companyPlaceholder")}
                  {...register("company")}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="status">{t("fields.status")}</Label>
                <select
                  id="status"
                  {...register("status")}
                  className="flex h-10 w-full rounded-[3px] border border-brand-border bg-brand-surface text-brand-foreground px-3 py-2 text-sm ring-offset-brand-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary focus-visible:ring-offset-2"
                >
                  <option value="NEW">{t("crm.leads.statuses.NEW")}</option>
                  <option value="IN_PROGRESS">{t("crm.leads.statuses.IN_PROGRESS")}</option>
                  <option value="CONVERTED">{t("crm.leads.statuses.CONVERTED")}</option>
                  <option value="ARCHIVED">{t("crm.leads.statuses.ARCHIVED")}</option>
                  <option value="REJECTED">{t("crm.leads.statuses.REJECTED")}</option>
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
                <Button type="submit" disabled={updateLead.isPending}>
                  {updateLead.isPending ? t("crm.leads.edit.submitting") : t("crm.leads.edit.submit")}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      </div>
    </ProtectedRoute>
  );
}
