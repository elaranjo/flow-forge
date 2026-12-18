"use client";

import { useParams, useRouter } from "next/navigation";
import { ArrowLeft, Calendar, CheckCircle2, Circle, Clock, AlertCircle } from "lucide-react";
import { Button, Card, CardContent, CardHeader, CardTitle } from "@flowforge/ui";
import { TimelineCard } from "@flowforge/ui/components/timeline";
import { ProtectedRoute } from "@/components/auth/protected-route";
import { PermissionGate } from "@/components/auth/permission-gate";
import { trpc } from "@/lib/trpc";
import { DeleteConfirmationDialog } from "@/components/common/delete-confirmation-dialog";
import { useI18n } from "@/providers/i18n-provider";

export default function TaskDetailPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const id = params?.id ?? "";
  const { t } = useI18n();

  const { data: task, isLoading } = trpc.tasks.getById.useQuery({ id });

  const { data: activities } = trpc.activity.getByEntity.useQuery({
    entityType: "TASK",
    entityId: id,
    limit: 20,
  });

  // Delete mutation
  const deleteTask = trpc.tasks.remove.useMutation();

  const handleDelete = async () => {
    await deleteTask.mutateAsync({ id });
    router.push("/tasks");
  };

  if (isLoading) {
    return (
      <ProtectedRoute>
        <div className="flex items-center justify-center py-12">
          <p className="text-brand-muted">{t("tasks.detail.loading")}</p>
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
            {t("tasks.detail.backToList")}
          </Button>
          <Card>
            <CardContent className="py-12 text-center">
              <p className="text-brand-muted">{t("tasks.detail.notFound")}</p>
            </CardContent>
          </Card>
        </div>
      </ProtectedRoute>
    );
  }

  const statusConfig = {
    TODO: { icon: Circle, color: 'text-gray-500', bg: 'bg-gray-100', label: 'To Do' },
    IN_PROGRESS: { icon: Clock, color: 'text-blue-500', bg: 'bg-blue-100', label: 'In Progress' },
    BLOCKED: { icon: AlertCircle, color: 'text-red-500', bg: 'bg-red-100', label: 'Blocked' },
    DONE: { icon: CheckCircle2, color: 'text-green-500', bg: 'bg-green-100', label: 'Done' },
  };

  const StatusIcon = statusConfig[task.status]?.icon || Circle;

  return (
    <ProtectedRoute>
      <div className="p-4 space-y-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-4">
            <Button variant="ghost" size="sm" onClick={() => router.back()}>
              <ArrowLeft className="w-4 h-4 mr-2" />
              {t("tasks.detail.back")}
            </Button>
            <div>
              <h1 className="text-3xl font-bold">{task.title}</h1>
              <div className="flex items-center gap-2 mt-1">
                <span className={`flex items-center gap-1 text-xs px-2 py-1 rounded-full ${statusConfig[task.status]?.bg}`}>
                  <StatusIcon className={`w-3 h-3 ${statusConfig[task.status]?.color}`} />
                  {statusConfig[task.status]?.label}
                </span>
              </div>
            </div>
          </div>
          <div className="flex gap-2">
            <PermissionGate permission="tasks.edit">
              <Button variant="outline" onClick={() => router.push(`/tasks/${id}/edit`)}>
                {t("common.actions.edit")}
              </Button>
            </PermissionGate>
            <PermissionGate permission="tasks.delete">
              <DeleteConfirmationDialog
                title={t("tasks.detail.deleteTitle")}
                description={t("tasks.detail.deleteDescription", { name: task.title })}
                entityName={t("tasks.title")}
                onConfirm={handleDelete}
              />
            </PermissionGate>
          </div>
        </div>

        <div className="grid gap-6 md:grid-cols-3">
          <div className="md:col-span-2 space-y-6">
            <Card>
              <CardHeader>
                <CardTitle>{t("tasks.detail.information")}</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                {task.description && (
                  <div>
                    <p className="text-sm font-medium mb-2">{t("tasks.detail.description")}</p>
                    <p className="text-sm text-brand-muted whitespace-pre-wrap">
                      {task.description}
                    </p>
                  </div>
                )}
                {task.dueDate && (
                  <div className="flex items-center gap-3">
                    <Calendar className="w-5 h-5 text-brand-muted" />
                    <div>
                      <p className="text-sm font-medium">{t("tasks.detail.dueDate")}</p>
                      <p className="text-sm text-brand-muted">
                        {new Date(task.dueDate).toLocaleDateString()}
                      </p>
                    </div>
                  </div>
                )}
                <div className="flex items-center gap-3">
                  <Calendar className="w-5 h-5 text-brand-muted" />
                  <div>
                    <p className="text-sm font-medium">{t("tasks.detail.created")}</p>
                    <p className="text-sm text-brand-muted">
                      {new Date(task.createdAt).toLocaleDateString()}
                    </p>
                  </div>
                </div>
              </CardContent>
            </Card>

            <TimelineCard items={(activities as any) || []} />
          </div>

          <div className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle>{t("tasks.detail.quickActions")}</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                {task.status !== 'DONE' && (
                  <Button variant="outline" className="w-full justify-start">
                    {t("tasks.detail.markDone")}
                  </Button>
                )}
                <Button variant="outline" className="w-full justify-start">
                  {t("tasks.detail.addComment")}
                </Button>
                <Button variant="outline" className="w-full justify-start">
                  {t("tasks.detail.setReminder")}
                </Button>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>{t("tasks.detail.related")}</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <div>
                  <p className="text-sm font-medium">{t("tasks.detail.assigned")}</p>
                  <p className="text-sm text-brand-muted">
                    {task.assigneeId || t("tasks.detail.unassigned")}
                  </p>
                </div>
                {task.leadId && (
                  <div>
                    <p className="text-sm font-medium">{t("crm.leads.entity")}</p>
                    <p className="text-sm text-brand-muted">{task.leadId}</p>
                  </div>
                )}
                {task.dealId && (
                  <div>
                    <p className="text-sm font-medium">{t("crm.deals.entity")}</p>
                    <p className="text-sm text-brand-muted">{task.dealId}</p>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      </div>
    </ProtectedRoute>
  );
}
