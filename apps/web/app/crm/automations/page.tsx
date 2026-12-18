"use client";

import { useState } from "react";
import { Card, CardContent, CardHeader, CardTitle, Button, Input, Label } from "@flowforge/ui";
import { ProtectedRoute } from "@/components/auth/protected-route";
import { trpc } from "@/lib/trpc";
import { useToast } from "@flowforge/ui";
import { Plus, Trash2, Edit2, ToggleLeft, ToggleRight } from "lucide-react";
import { useI18n } from "@/providers/i18n-provider";

export default function AutomationsPage() {
  const { t } = useI18n();
  const { toast } = useToast();
  const [showForm, setShowForm] = useState(false);
  const [formData, setFormData] = useState({
    name: "",
    description: "",
    trigger: "DEAL_CREATED",
    action: "MOVE_TO_STAGE",
    actionData: {},
  });

  const { data: automations, refetch } = trpc.automations.list.useQuery();
  const createMutation = trpc.automations.create.useMutation({
    onSuccess: () => {
      toast({
        variant: "success",
        title: t("legacy.crm.automations.toasts.createdTitle"),
        description: t("legacy.crm.automations.toasts.createdDescription"),
      });
      setFormData({
        name: "",
        description: "",
        trigger: "DEAL_CREATED",
        action: "MOVE_TO_STAGE",
        actionData: {},
      });
      setShowForm(false);
      refetch();
    },
    onError: (error: any) => {
      toast({
        variant: "error",
        title: t("legacy.crm.automations.toasts.createErrorTitle"),
        description: error.message,
      });
    },
  });

  const deleteMutation = trpc.automations.delete.useMutation({
    onSuccess: () => {
      toast({
        variant: "success",
        title: t("legacy.crm.automations.toasts.deletedTitle"),
        description: t("legacy.crm.automations.toasts.deletedDescription"),
      });
      refetch();
    },
    onError: (error: any) => {
      toast({
        variant: "error",
        title: t("legacy.crm.automations.toasts.deleteErrorTitle"),
        description: error.message,
      });
    },
  });

  const updateMutation = trpc.automations.update.useMutation({
    onSuccess: () => {
      toast({
        variant: "success",
        title: t("legacy.crm.automations.toasts.updatedTitle"),
        description: t("legacy.crm.automations.toasts.updatedDescription"),
      });
      refetch();
    },
    onError: (error: any) => {
      toast({
        variant: "error",
        title: t("legacy.crm.automations.toasts.updateErrorTitle"),
        description: error.message,
      });
    },
  });

  const handleCreate = async () => {
    if (!formData.name.trim()) {
      toast({
        variant: "error",
        title: t("legacy.crm.automations.requiredTitle"),
        description: t("legacy.crm.automations.requiredDescription"),
      });
      return;
    }

    await createMutation.mutateAsync({
      name: formData.name,
      description: formData.description,
      trigger: formData.trigger as any,
      action: formData.action as any,
      actionData: formData.actionData,
    });
  };

  const handleDelete = async (id: string) => {
    if (confirm(t("legacy.crm.automations.confirmDelete"))) {
      await deleteMutation.mutateAsync({ id });
    }
  };

  const handleToggle = async (automation: any) => {
    await updateMutation.mutateAsync({
      id: automation.id,
      data: { enabled: !automation.enabled },
    });
  };

  return (
    <ProtectedRoute>
      <div className="p-6 space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold tracking-tight">{t("legacy.crm.automations.title")}</h1>
            <p className="text-sm text-brand-muted mt-1">
              {t("legacy.crm.automations.description")}
            </p>
          </div>
          <Button onClick={() => setShowForm(!showForm)} className="gap-2">
            <Plus className="w-4 h-4" />
            {t("legacy.crm.automations.newButton")}
          </Button>
        </div>

        {showForm && (
          <Card>
            <CardHeader>
              <CardTitle>{t("legacy.crm.automations.createTitle")}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div>
                <Label htmlFor="name">{t("fields.name")}</Label>
                <Input
                  id="name"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  placeholder={t("legacy.crm.automations.namePlaceholder")}
                />
              </div>

              <div>
                <Label htmlFor="description">{t("fields.description")}</Label>
                <Input
                  id="description"
                  value={formData.description}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  placeholder={t("legacy.crm.automations.descriptionPlaceholder")}
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label htmlFor="trigger">{t("legacy.crm.automations.trigger")}</Label>
                  <select
                    id="trigger"
                    value={formData.trigger}
                    onChange={(e) => setFormData({ ...formData, trigger: e.target.value })}
                    className="w-full px-3 py-2 border border-brand-border rounded-[3px] bg-brand-surface text-brand-foreground text-sm focus:outline-none focus:ring-2 focus:ring-brand-primary"
                  >
                    <option value="DEAL_CREATED">{t("legacy.crm.automations.triggers.DEAL_CREATED")}</option>
                    <option value="DEAL_STATUS_CHANGED">{t("legacy.crm.automations.triggers.DEAL_STATUS_CHANGED")}</option>
                    <option value="DEAL_VALUE_CHANGED">{t("legacy.crm.automations.triggers.DEAL_VALUE_CHANGED")}</option>
                    <option value="LEAD_CONVERTED">{t("legacy.crm.automations.triggers.LEAD_CONVERTED")}</option>
                    <option value="DEAL_OWNER_CHANGED">{t("legacy.crm.automations.triggers.DEAL_OWNER_CHANGED")}</option>
                  </select>
                </div>

                <div>
                  <Label htmlFor="action">{t("legacy.crm.automations.action")}</Label>
                  <select
                    id="action"
                    value={formData.action}
                    onChange={(e) => setFormData({ ...formData, action: e.target.value })}
                    className="w-full px-3 py-2 border border-brand-border rounded-[3px] bg-brand-surface text-brand-foreground text-sm focus:outline-none focus:ring-2 focus:ring-brand-primary"
                  >
                    <option value="MOVE_TO_STAGE">{t("legacy.crm.automations.actions.MOVE_TO_STAGE")}</option>
                    <option value="CHANGE_STATUS">{t("legacy.crm.automations.actions.CHANGE_STATUS")}</option>
                    <option value="ASSIGN_OWNER">{t("legacy.crm.automations.actions.ASSIGN_OWNER")}</option>
                    <option value="CREATE_TASK">{t("legacy.crm.automations.actions.CREATE_TASK")}</option>
                  </select>
                </div>
              </div>

              <div className="flex gap-2 justify-end">
                <Button
                  variant="outline"
                  onClick={() => setShowForm(false)}
                  disabled={createMutation.isPending}
                >
                  {t("common.actions.cancel")}
                </Button>
                <Button
                  onClick={handleCreate}
                  disabled={createMutation.isPending}
                >
                  {createMutation.isPending ? t("common.actions.creating") : t("common.actions.create")}
                </Button>
              </div>
            </CardContent>
          </Card>
        )}

        {automations && automations.length > 0 ? (
          <div className="grid gap-4">
            {automations.map((automation: any) => (
              <Card key={automation.id}>
                <CardContent className="pt-6">
                  <div className="flex items-start justify-between">
                    <div className="flex-1">
                      <h3 className="font-semibold text-lg">{automation.name}</h3>
                      {automation.description && (
                        <p className="text-sm text-brand-muted mt-1">{automation.description}</p>
                      )}
                      <div className="flex gap-4 mt-3 text-sm">
                        <span className="px-2 py-1 bg-blue-100 text-blue-700 rounded">
                          {automation.trigger}
                        </span>
                        <span className="px-2 py-1 bg-green-100 text-green-700 rounded">
                          {automation.action}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => handleToggle(automation)}
                        className="p-2 hover:bg-gray-100 rounded-lg transition"
                      >
                        {automation.enabled ? (
                          <ToggleRight className="w-5 h-5 text-green-600" />
                        ) : (
                          <ToggleLeft className="w-5 h-5 text-gray-400" />
                        )}
                      </button>

                      <button
                        onClick={() => handleDelete(automation.id)}
                        className="p-2 hover:bg-red-100 rounded-lg transition"
                      >
                        <Trash2 className="w-5 h-5 text-red-600" />
                      </button>
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        ) : (
          <Card>
            <CardContent className="pt-6 text-center">
              <p className="text-brand-muted">{t("legacy.crm.automations.empty")}</p>
              <Button
                variant="outline"
                onClick={() => setShowForm(true)}
                className="mt-4 gap-2"
              >
                <Plus className="w-4 h-4" />
                {t("legacy.crm.automations.createFirst")}
              </Button>
            </CardContent>
          </Card>
        )}
      </div>
    </ProtectedRoute>
  );
}
