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

const buildUpdateContactSchema = (t: (key: string, values?: Record<string, string | number>) => string) =>
  z.object({
    name: z.string().min(1, t("validation.required", { field: t("fields.name") })),
    email: z
      .string()
      .email(t("validation.email"))
      .optional()
      .or(z.literal("")),
    phone: z.string().optional(),
    position: z.string().optional(),
    type: z.enum(["B2B", "B2C"]),
  });

type UpdateContactInput = z.infer<ReturnType<typeof buildUpdateContactSchema>>;

export default function EditContactPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const { toast } = useToast();
  const id = params?.id ?? "";
  const { t } = useI18n();

  const { data: contact, isLoading } = trpc.contacts.getById.useQuery({ id });

  const updateContactSchema = useMemo(() => buildUpdateContactSchema(t), [t]);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<UpdateContactInput>({
    resolver: zodResolver(updateContactSchema),
    values: contact ? {
      name: contact.name,
      email: contact.email || "",
      phone: contact.phone || "",
      position: contact.position || "",
      type: contact.type,
    } : undefined,
  });

  const updateContact = trpc.contacts.update.useMutation({
    onSuccess: () => {
      toast({
        variant: "success",
        title: t("crm.contacts.edit.successTitle"),
        description: t("crm.contacts.edit.successDescription"),
      });
      router.push(`/crm/contacts/${id}`);
    },
    onError: (error: any) => {
      toast({
        variant: "error",
        title: t("crm.contacts.edit.errorTitle"),
        description: error.message,
      });
    },
  });

  const onSubmit = (data: UpdateContactInput) => {
    updateContact.mutate({
      id,
      data: {
        name: data.name,
        email: data.email || undefined,
        phone: data.phone || undefined,
        position: data.position || undefined,
        type: data.type,
      },
    });
  };

  if (isLoading) {
    return (
      <ProtectedRoute>
        <div className="flex items-center justify-center py-12">
          <p className="text-brand-muted">{t("crm.contacts.edit.loading")}</p>
        </div>
      </ProtectedRoute>
    );
  }

  if (!contact) {
    return (
      <ProtectedRoute>
        <div className="space-y-4">
          <Button variant="ghost" onClick={() => router.back()}>
            <ArrowLeft className="w-4 h-4 mr-2" />
            {t("crm.contacts.detail.back")}
          </Button>
          <Card>
            <CardContent className="py-12 text-center">
              <p className="text-brand-muted">{t("crm.contacts.edit.notFound")}</p>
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
            {t("crm.contacts.detail.back")}
          </Button>
          <div>
            <h1 className="text-3xl font-bold">{t("crm.contacts.edit.title")}</h1>
            <p className="text-brand-muted mt-1">{t("crm.contacts.edit.description")}</p>
          </div>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>{t("crm.contacts.detail.information")}</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="name">
                  {t("fields.name")} {t("common.requiredIndicator")}
                </Label>
                <Input
                  id="name"
                  placeholder={t("crm.contacts.form.namePlaceholder")}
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
                  placeholder={t("crm.contacts.form.emailPlaceholder")}
                  {...register("email")}
                />
                {errors.email && (
                  <p className="text-sm text-brand-danger">{errors.email.message}</p>
                )}
              </div>

              <div className="space-y-2">
                <Label htmlFor="phone">{t("fields.phone")}</Label>
                <Input
                  id="phone"
                  placeholder={t("crm.contacts.form.phonePlaceholder")}
                  {...register("phone")}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="position">{t("fields.position")}</Label>
                <Input
                  id="position"
                  placeholder={t("crm.contacts.form.positionPlaceholder")}
                  {...register("position")}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="type">{t("fields.type")}</Label>
                <select
                  id="type"
                  {...register("type")}
                  className="flex h-10 w-full rounded-[3px] border border-brand-border bg-brand-surface text-brand-foreground px-3 py-2 text-sm ring-offset-brand-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary focus-visible:ring-offset-2"
                >
                  <option value="B2B">{t("crm.contacts.types.B2B")}</option>
                  <option value="B2C">{t("crm.contacts.types.B2C")}</option>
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
                <Button type="submit" disabled={updateContact.isPending}>
                  {updateContact.isPending ? t("crm.contacts.edit.submitting") : t("crm.contacts.edit.submit")}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      </div>
    </ProtectedRoute>
  );
}
