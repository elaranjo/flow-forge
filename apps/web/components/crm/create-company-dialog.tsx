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

const buildCreateCompanySchema = (t: (key: string, values?: Record<string, string | number>) => string) =>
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

type CreateCompanyInput = z.infer<ReturnType<typeof buildCreateCompanySchema>>;

export function CreateCompanyDialog() {
  const [open, setOpen] = useState(false);
  const { toast } = useToast();
  const utils = trpc.useUtils();
  const { t } = useI18n();

  const createCompanySchema = useMemo(() => buildCreateCompanySchema(t), [t]);

  const {
    register,
    handleSubmit,
    formState: { errors },
    reset,
  } = useForm<CreateCompanyInput>({
    resolver: zodResolver(createCompanySchema),
  });

  const createCompany = trpc.companies.create.useMutation({
    onSuccess: () => {
      toast({
        variant: "success",
        title: t("crm.companies.create.successTitle"),
        description: t("crm.companies.create.successDescription"),
      });
      utils.companies.list.invalidate();
      reset();
      setOpen(false);
    },
    onError: (error) => {
      toast({
        variant: "error",
        title: t("crm.companies.create.errorTitle"),
        description: error.message,
      });
    },
  });

  const onSubmit = (data: CreateCompanyInput) => {
    createCompany.mutate({
      name: data.name,
      website: data.website || undefined,
      industry: data.industry || undefined,
      size: data.size || undefined,
    });
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="primary">
          <Plus className="w-4 h-4 mr-2" />
          {t("crm.companies.create.trigger")}
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-[500px]">
        <DialogHeader>
          <DialogTitle>{t("crm.companies.create.title")}</DialogTitle>
          <DialogDescription>{t("crm.companies.create.description")}</DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="name">
              {t("fields.name")} {t("common.requiredIndicator")}
            </Label>
            <Input
              id="name"
              placeholder={t("crm.companies.form.namePlaceholder")}
              {...register("name")}
              error={errors.name?.message}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="website">{t("fields.website")}</Label>
            <Input
              id="website"
              type="url"
              placeholder={t("crm.companies.form.websitePlaceholder")}
              {...register("website")}
              error={errors.website?.message}
            />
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
              onClick={() => setOpen(false)}
            >
              {t("common.actions.cancel")}
            </Button>
            <Button type="submit" disabled={createCompany.isPending}>
              {createCompany.isPending ? t("crm.companies.create.submitting") : t("crm.companies.create.submit")}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
