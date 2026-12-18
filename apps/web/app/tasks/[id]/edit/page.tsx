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

const buildUpdateTaskSchema = (t: (key: string, values?: Record<string, string | number>) => string) =>
  z.object({
    title: z.string().min(1, t("validation.required", { field: t("fields.title") })),
    description: z.string().optional(),
    status: z.enum(["TODO", "IN_PROGRESS", "BLOCKED", "DONE"]),
    dueDate: z.string().optional(),
  });

type UpdateTaskInput = z.infer<ReturnType<typeof buildUpdateTaskSchema>>;

export default function EditTaskPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const { toast } = useToast();
  const id = params?.id ?? "";
  const { t } = useI18n();

  const { data: task, isLoading } = trpc.tasks.getById.useQuery({ id });

  const updateTaskSchema = useMemo(() => buildUpdateTaskSchema(t), [t]);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<UpdateTaskInput>({
    resolver: zodResolver(updateTaskSchema),
    values: task ? {
      title: task.title,
      description: task.description || "",
      status: task.status,
      dueDate: task.dueDate ? new Date(task.dueDate).toISOString().split('T')[0] : "",
    } : undefined,
  });

  const updateTask = trpc.tasks.update.useMutation({
    onSuccess: () => {
      toast({
        variant: "success",
        title: t("tasks.edit.successTitle"),
        description: t("tasks.edit.successDescription"),
      });
      router.push(`/tasks/${id}`);
    },
    onError: (error: any) => {
      toast({
        variant: "error",
        title: t("tasks.edit.errorTitle"),
        description: error.message,
      });
    },
  });

  const onSubmit = (data: UpdateTaskInput) => {
    updateTask.mutate({
      id,
      data: {
        title: data.title,
        description: data.description || undefined,
        status: data.status,
        dueDate: data.dueDate ? new Date(data.dueDate).toISOString() : undefined,
      },
    });
  };

  if (isLoading) {
    return (
      <ProtectedRoute>
        <div className="flex items-center justify-center py-12">
          <p className="text-brand-muted">{t("tasks.edit.loading")}</p>
        </div>
      </ProtectedRoute>
    );
  }

  if (!task) {
    return (
      <ProtectedRoute>
        <div className="space-y-4">
          <Button variant="ghost" onClick={() => router.back()}>
            <ArrowLeft className="w-4 h-4 mr-2" />
            {t("tasks.detail.back")}
          </Button>
          <Card>
            <CardContent className="py-12 text-center">
              <p className="text-brand-muted">{t("tasks.edit.notFound")}</p>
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
            {t("tasks.detail.back")}
          </Button>
          <div>
            <h1 className="text-3xl font-bold">{t("tasks.edit.title")}</h1>
            <p className="text-brand-muted mt-1">{t("tasks.edit.description")}</p>
          </div>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>{t("tasks.detail.information")}</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="title">
                  {t("fields.title")} {t("common.requiredIndicator")}
                </Label>
                <Input
                  id="title"
                  placeholder={t("tasks.form.titlePlaceholder")}
                  {...register("title")}
                />
                {errors.title && (
                  <p className="text-sm text-brand-danger">{errors.title.message}</p>
                )}
              </div>

              <div className="space-y-2">
                <Label htmlFor="description">{t("tasks.detail.description")}</Label>
                <textarea
                  id="description"
                  placeholder={t("tasks.form.descriptionPlaceholder")}
                  rows={3}
                  {...register("description")}
                  className="flex min-h-[80px] w-full rounded-[3px] border border-brand-border bg-brand-surface text-brand-foreground px-3 py-2 text-sm ring-offset-brand-surface placeholder:text-brand-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary focus-visible:ring-offset-2"
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="dueDate">{t("tasks.detail.dueDate")}</Label>
                <Input
                  id="dueDate"
                  type="date"
                  {...register("dueDate")}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="status">{t("tasks.filters.status")}</Label>
                <select
                  id="status"
                  {...register("status")}
                  className="flex h-10 w-full rounded-[3px] border border-brand-border bg-brand-surface text-brand-foreground px-3 py-2 text-sm ring-offset-brand-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary focus-visible:ring-offset-2"
                >
                  <option value="TODO">{t("tasks.statuses.TODO")}</option>
                  <option value="IN_PROGRESS">{t("tasks.statuses.IN_PROGRESS")}</option>
                  <option value="BLOCKED">{t("tasks.statuses.BLOCKED")}</option>
                  <option value="DONE">{t("tasks.statuses.DONE")}</option>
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
                <Button type="submit" disabled={updateTask.isPending}>
                  {updateTask.isPending ? t("tasks.edit.submitting") : t("tasks.edit.submit")}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      </div>
    </ProtectedRoute>
  );
}
