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

const buildCreateContactSchema = (t: (key: string, values?: Record<string, string | number>) => string) =>
  z.object({
    name: z.string().min(1, t("validation.required", { field: t("fields.name") })),
    email: z
      .string()
      .email(t("validation.email"))
      .optional()
      .or(z.literal("")),
    phone: z.string().optional(),
    position: z.string().optional(),
    type: z.enum(["B2B", "B2C"]).default("B2B"),
  });

type CreateContactInput = z.infer<ReturnType<typeof buildCreateContactSchema>>;

export interface CreateContactDialogProps {
  companyId?: string;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  trigger?: React.ReactNode;
  onSuccess?: () => void;
}

export function CreateContactDialog({
  companyId,
  open: controlledOpen,
  onOpenChange: controlledOnOpenChange,
  trigger,
  onSuccess,
}: CreateContactDialogProps = {}) {
  const [uncontrolledOpen, setUncontrolledOpen] = useState(false);
  const isControlled = controlledOpen !== undefined;
  const open = isControlled ? controlledOpen : uncontrolledOpen;
  const setOpen = isControlled ? (controlledOnOpenChange ?? (() => {})) : setUncontrolledOpen;

  const { toast } = useToast();
  const utils = trpc.useUtils();
  const { t } = useI18n();

  const createContactSchema = useMemo(() => buildCreateContactSchema(t), [t]);

  const {
    register,
    handleSubmit,
    formState: { errors },
    reset,
  } = useForm<CreateContactInput>({
    resolver: zodResolver(createContactSchema) as any,
    defaultValues: {
      type: "B2B",
    },
  });

  const createContact = trpc.contacts.create.useMutation({
    onSuccess: () => {
      toast({
        variant: "success",
        title: t("crm.contacts.create.successTitle"),
        description: t("crm.contacts.create.successDescription"),
      });
      utils.contacts.list.invalidate();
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
        title: t("crm.contacts.create.errorTitle"),
        description: error.message,
      });
    },
  });

  const onSubmit = (data: CreateContactInput) => {
    createContact.mutate({
      name: data.name,
      email: data.email || undefined,
      phone: data.phone || undefined,
      position: data.position || undefined,
      type: data.type,
      companyId: companyId || undefined,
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
            {t("crm.contacts.create.trigger")}
          </Button>
        </DialogTrigger>
      ) : null}
      <DialogContent className="sm:max-w-[500px]">
        <DialogHeader>
          <DialogTitle>{t("crm.contacts.create.title")}</DialogTitle>
          <DialogDescription>{t("crm.contacts.create.description")}</DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit(onSubmit as any)} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="name">
              {t("fields.name")} {t("common.requiredIndicator")}
            </Label>
            <Input
              id="name"
              placeholder={t("crm.contacts.form.namePlaceholder")}
              {...register("name")}
              error={errors.name?.message}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="email">{t("fields.email")}</Label>
            <Input
              id="email"
              type="email"
              placeholder={t("crm.contacts.form.emailPlaceholder")}
              {...register("email")}
              error={errors.email?.message}
            />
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
              className="flex h-10 w-full rounded-md border border-brand-border bg-brand-surface text-brand-foreground px-3 py-2 text-sm ring-offset-brand-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary focus-visible:ring-offset-2"
            >
              <option value="B2B">{t("crm.contacts.types.B2B")}</option>
              <option value="B2C">{t("crm.contacts.types.B2C")}</option>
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
            <Button type="submit" disabled={createContact.isPending}>
              {createContact.isPending ? t("crm.contacts.create.submitting") : t("crm.contacts.create.submit")}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
