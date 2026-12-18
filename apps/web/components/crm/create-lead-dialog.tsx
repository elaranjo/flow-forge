"use client";

import { useMemo, useState } from "react";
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

const buildCreateLeadSchema = (t: (key: string, values?: Record<string, string | number>) => string) =>
  z.object({
    name: z.string().min(1, t("validation.required", { field: t("fields.name") })),
    email: z
      .string()
      .email(t("validation.email"))
      .optional()
      .or(z.literal("")),
    company: z.string().optional(),
    status: z.enum(["NEW", "IN_PROGRESS", "CONVERTED", "ARCHIVED"]).default("NEW"),
  });

type CreateLeadInput = z.infer<ReturnType<typeof buildCreateLeadSchema>>;

export function CreateLeadDialog() {
  const [open, setOpen] = useState(false);
  const { toast } = useToast();
  const utils = trpc.useUtils();
  const { t } = useI18n();

  const createLeadSchema = useMemo(() => buildCreateLeadSchema(t), [t]);

  const {
    register,
    handleSubmit,
    formState: { errors },
    reset,
  } = useForm<CreateLeadInput>({
    resolver: zodResolver(createLeadSchema) as any,
    defaultValues: {
      status: "NEW",
    },
  });

  const createLead = trpc.leads.create.useMutation({
    onSuccess: () => {
      toast({
        variant: "success",
        title: t("crm.leads.create.successTitle"),
        description: t("crm.leads.create.successDescription"),
      });
      utils.leads.list.invalidate();
      utils.leads.filter.invalidate();
      reset();
      setOpen(false);
    },
    onError: (error) => {
      toast({
        variant: "error",
        title: t("crm.leads.create.errorTitle"),
        description: error.message,
      });
    },
  });

  const onSubmit = (data: CreateLeadInput) => {
    createLead.mutate({
      name: data.name,
      email: data.email || undefined,
      company: data.company || undefined,
      status: data.status,
    });
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="primary">
          <Plus className="w-4 h-4 mr-2" />
          {t("crm.leads.create.trigger")}
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-[500px]">
        <DialogHeader>
          <DialogTitle>{t("crm.leads.create.title")}</DialogTitle>
          <DialogDescription>{t("crm.leads.create.description")}</DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit(onSubmit as any)} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="name">
              {t("fields.name")} {t("common.requiredIndicator")}
            </Label>
            <Input
              id="name"
              placeholder={t("crm.leads.form.namePlaceholder")}
              {...register("name")}
              error={errors.name?.message}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="email">{t("fields.email")}</Label>
            <Input
              id="email"
              type="email"
              placeholder={t("crm.leads.form.emailPlaceholder")}
              {...register("email")}
              error={errors.email?.message}
            />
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
              className="flex h-10 w-full rounded-md border border-brand-border bg-brand-surface text-brand-foreground px-3 py-2 text-sm ring-offset-brand-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary focus-visible:ring-offset-2"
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
              onClick={() => setOpen(false)}
            >
              {t("common.actions.cancel")}
            </Button>
            <Button type="submit" disabled={createLead.isPending}>
              {createLead.isPending ? t("crm.leads.create.submitting") : t("crm.leads.create.submit")}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
