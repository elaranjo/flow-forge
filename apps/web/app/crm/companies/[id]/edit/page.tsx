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

const buildUpdateCompanySchema = (t: (key: string, values?: Record<string, string | number>) => string) =>
  z.object({
    name: z.string().min(1, t("validation.required", { field: t("fields.name") })),
    website: z
      .string()
      .url(t("validation.url"))
      .optional()
      .or(z.literal("")),
    industry: z.string().optional(),
    size: z.string().optional(),
  });

type UpdateCompanyInput = z.infer<ReturnType<typeof buildUpdateCompanySchema>>;

export default function EditCompanyPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const { toast } = useToast();
  const id = params?.id ?? "";
  const { t } = useI18n();

  const { data: company, isLoading } = trpc.companies.getById.useQuery({ id });
  const updateCompanySchema = useMemo(() => buildUpdateCompanySchema(t), [t]);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<UpdateCompanyInput>({
    resolver: zodResolver(updateCompanySchema),
    values: company ? {
      name: company.name,
      website: company.website || "",
      industry: company.industry || "",
      size: company.size || "",
    } : undefined,
  });

  const updateCompany = trpc.companies.update.useMutation({
    onSuccess: () => {
      toast({
        variant: "success",
        title: t("crm.companies.edit.successTitle"),
        description: t("crm.companies.edit.successDescription"),
      });
      router.push(`/crm/companies/${id}`);
    },
    onError: (error: any) => {
      toast({
        variant: "error",
        title: t("crm.companies.edit.errorTitle"),
        description: error.message,
      });
    },
  });

  const onSubmit = (data: UpdateCompanyInput) => {
    updateCompany.mutate({
      id,
      data: {
        name: data.name,
        website: data.website || undefined,
        industry: data.industry || undefined,
        size: data.size || undefined,
      },
    });
  };

  if (isLoading) {
    return (
      <ProtectedRoute>
        <div className="flex items-center justify-center py-12">
          <p className="text-brand-muted">{t("crm.companies.edit.loading")}</p>
        </div>
      </ProtectedRoute>
    );
  }

  if (!company) {
    return (
      <ProtectedRoute>
        <div className="space-y-4">
          <Button variant="ghost" onClick={() => router.back()}>
            <ArrowLeft className="w-4 h-4 mr-2" />
            {t("crm.companies.detail.back")}
          </Button>
          <Card>
            <CardContent className="py-12 text-center">
              <p className="text-brand-muted">{t("crm.companies.edit.notFound")}</p>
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
            {t("crm.companies.detail.back")}
          </Button>
          <div>
            <h1 className="text-3xl font-bold">{t("crm.companies.edit.title")}</h1>
            <p className="text-brand-muted mt-1">{t("crm.companies.edit.description")}</p>
          </div>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>{t("crm.companies.detail.information")}</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="name">
                  {t("fields.name")} {t("common.requiredIndicator")}
                </Label>
                <Input
                  id="name"
                  placeholder={t("crm.companies.form.namePlaceholder")}
                  {...register("name")}
                />
                {errors.name && (
                  <p className="text-sm text-brand-danger">{errors.name.message}</p>
                )}
              </div>

              <div className="space-y-2">
                <Label htmlFor="website">{t("fields.website")}</Label>
                <Input
                  id="website"
                  type="url"
                  placeholder={t("crm.companies.form.websitePlaceholder")}
                  {...register("website")}
                />
                {errors.website && (
                  <p className="text-sm text-brand-danger">{errors.website.message}</p>
                )}
              </div>

              <div className="space-y-2">
                <Label htmlFor="industry">{t("fields.industry")}</Label>
                <Input
                  id="industry"
                  placeholder={t("crm.companies.form.industryPlaceholder")}
                  {...register("industry")}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="size">{t("fields.size")}</Label>
                <Input
                  id="size"
                  placeholder={t("crm.companies.form.sizePlaceholder")}
                  {...register("size")}
                />
              </div>

              <div className="flex justify-end gap-3 pt-4">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => router.back()}
                >
                  {t("common.actions.cancel")}
                </Button>
                <Button type="submit" disabled={updateCompany.isPending}>
                  {updateCompany.isPending ? t("crm.companies.edit.submitting") : t("crm.companies.edit.submit")}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      </div>
    </ProtectedRoute>
  );
}
