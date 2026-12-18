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

const buildCreateTaskSchema = (t: (key: string, values?: Record<string, string | number>) => string) =>
  z.object({
    title: z.string().min(1, t("validation.required", { field: t("fields.title") })),
    description: z.string().optional(),
    status: z.enum(["TODO", "IN_PROGRESS", "BLOCKED", "DONE"]).default("TODO"),
    dueDate: z.string().optional(),
  });

type CreateTaskInput = z.infer<ReturnType<typeof buildCreateTaskSchema>>;

export interface CreateTaskDialogProps {
  leadId?: string;
  dealId?: string;
  defaultTitle?: string;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  trigger?: React.ReactNode;
  onSuccess?: () => void;
}

export function CreateTaskDialog({
  leadId,
  dealId,
  defaultTitle = "",
  open: controlledOpen,
  onOpenChange: controlledOnOpenChange,
  trigger,
  onSuccess,
}: CreateTaskDialogProps = {}) {
  const [uncontrolledOpen, setUncontrolledOpen] = useState(false);
  const isControlled = controlledOpen !== undefined;
  const open = isControlled ? controlledOpen : uncontrolledOpen;
  const setOpen = isControlled ? (controlledOnOpenChange ?? (() => {})) : setUncontrolledOpen;

  const { toast } = useToast();
  const utils = trpc.useUtils();
  const { t } = useI18n();

  const createTaskSchema = useMemo(() => buildCreateTaskSchema(t), [t]);

  const {
    register,
    handleSubmit,
    formState: { errors },
    reset,
  } = useForm<CreateTaskInput>({
    resolver: zodResolver(createTaskSchema) as any,
    defaultValues: {
      title: defaultTitle,
      status: "TODO",
    },
  });

  useEffect(() => {
    if (open) {
      reset({
        title: defaultTitle,
        status: "TODO",
      });
    }
  }, [open, defaultTitle, reset]);

  const createTask = trpc.tasks.create.useMutation({
    onSuccess: () => {
      toast({
        variant: "success",
        title: t("tasks.create.successTitle"),
        description: t("tasks.create.successDescription"),
      });
      utils.tasks.list.invalidate();
      utils.activity.getByEntity.invalidate();
      reset();
      setOpen(false);
      onSuccess?.();
    },
    onError: (error) => {
      toast({
        variant: "error",
        title: t("tasks.create.errorTitle"),
        description: error.message,
      });
    },
  });

  const onSubmit = (data: CreateTaskInput) => {
    createTask.mutate({
      title: data.title,
      description: data.description || undefined,
      status: data.status,
      dueDate: data.dueDate ? new Date(data.dueDate).toISOString() : undefined,
      leadId: leadId || undefined,
      dealId: dealId || undefined,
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
            {t("tasks.create.trigger")}
          </Button>
        </DialogTrigger>
      ) : null}
      <DialogContent className="sm:max-w-[500px]">
        <DialogHeader>
          <DialogTitle>{t("tasks.create.title")}</DialogTitle>
          <DialogDescription>{t("tasks.create.description")}</DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit(onSubmit as any)} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="title">
              {t("fields.title")} {t("common.requiredIndicator")}
            </Label>
            <Input
              id="title"
              placeholder={t("tasks.form.titlePlaceholder")}
              {...register("title")}
              error={errors.title?.message}
            />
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
              onClick={() => setOpen(false)}
            >
              {t("common.actions.cancel")}
            </Button>
            <Button type="submit" disabled={createTask.isPending}>
              {createTask.isPending ? t("tasks.create.submitting") : t("tasks.create.submit")}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
