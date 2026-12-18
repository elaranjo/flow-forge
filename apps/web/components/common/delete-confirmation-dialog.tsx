"use client";

import { useState } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  Button,
  useToast,
} from "@flowforge/ui";
import { Trash2 } from "lucide-react";
import { useI18n } from "@/providers/i18n-provider";

interface DeleteConfirmationDialogProps {
  title: string;
  description: string;
  entityName: string;
  onConfirm: () => Promise<void>;
  trigger?: React.ReactNode;
}

export function DeleteConfirmationDialog({
  title,
  description,
  entityName,
  onConfirm,
  trigger,
}: DeleteConfirmationDialogProps) {
  const [open, setOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const { toast } = useToast();
  const { t } = useI18n();

  const handleDelete = async () => {
    try {
      setIsDeleting(true);
      await onConfirm();
      setOpen(false);
      toast({
        variant: "success",
        title: t("deleteDialog.successTitle", { entity: entityName }),
        description: t("deleteDialog.successDescription", { entity: entityName }),
      });
    } catch (error: any) {
      toast({
        variant: "error",
        title: t("deleteDialog.errorTitle"),
        description: error?.message || t("deleteDialog.errorDescription"),
      });
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {trigger || (
          <Button variant="outline">
            <Trash2 className="w-4 h-4 mr-2" />
            {t("common.actions.delete")}
          </Button>
        )}
      </DialogTrigger>
      <DialogContent className="sm:max-w-[425px]">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <div className="flex justify-end gap-3 pt-4">
          <Button
            type="button"
            variant="outline"
            onClick={() => setOpen(false)}
            disabled={isDeleting}
          >
            {t("common.actions.cancel")}
          </Button>
          <Button
            variant="destructive"
            onClick={handleDelete}
            disabled={isDeleting}
          >
            {isDeleting ? t("deleteDialog.deleting") : t("common.actions.delete")}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
