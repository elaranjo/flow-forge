'use client';

import { useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { Card, CardContent, CardHeader, CardTitle, Button, Badge } from '@flowforge/ui';
import { ProtectedRoute } from '@/components/auth/protected-route';
import { trpc } from '@/lib/trpc';
import { useI18n } from '@/providers/i18n-provider';
import { CheckCircle2, ArrowLeft, Loader2 } from 'lucide-react';
import Link from 'next/link';

export default function TaskDetailPage() {
  const params = useParams();
  const router = useRouter();
  const taskId = params.taskId as string;
  const { t } = useI18n();

  const [formData, setFormData] = useState<Record<string, any>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  const { data: task, isLoading } = trpc.workflows.getUserTask.useQuery({
    taskId,
  });

  const completeTaskMutation = trpc.workflows.completeUserTask.useMutation({
    onSuccess: () => {
      router.push('/workflows/tasks');
    },
    onError: (error) => {
      alert(`${t('legacy.workflows.alertForm.errorPrefix')}: ${error.message}`);
      setIsSubmitting(false);
    },
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);

    try {
      await completeTaskMutation.mutateAsync({
        taskId,
        result: formData,
      });
    } catch (error) {
      console.error(t('legacy.workflows.taskDetail.completeErrorLog'), error);
    }
  };

  const handleInputChange = (field: string, value: any) => {
    setFormData((prev) => ({
      ...prev,
      [field]: value,
    }));
  };

  const renderFormField = (field: any) => {
    const { name, label, type, required, options } = field;

    switch (type) {
      case 'text':
      case 'email':
      case 'number':
        return (
          <div key={name} className="space-y-2">
            <label className="text-sm font-medium text-brand-foreground">
              {label}
              {required && <span className="text-brand-danger ml-1">*</span>}
            </label>
            <input
              type={type}
              required={required}
              className="w-full px-3 py-2 border border-brand-border rounded-[3px] bg-brand-surface text-brand-foreground placeholder:text-brand-muted focus:outline-none focus:ring-1 focus:ring-brand-primary"
              value={formData[name] || ''}
              onChange={(e) => handleInputChange(name, e.target.value)}
            />
          </div>
        );

      case 'textarea':
        return (
          <div key={name} className="space-y-2">
            <label className="text-sm font-medium text-brand-foreground">
              {label}
              {required && <span className="text-brand-danger ml-1">*</span>}
            </label>
            <textarea
              required={required}
              rows={4}
              className="w-full px-3 py-2 border border-brand-border rounded-[3px] bg-brand-surface text-brand-foreground placeholder:text-brand-muted focus:outline-none focus:ring-1 focus:ring-brand-primary"
              value={formData[name] || ''}
              onChange={(e) => handleInputChange(name, e.target.value)}
            />
          </div>
        );

      case 'select':
        return (
          <div key={name} className="space-y-2">
            <label className="text-sm font-medium text-brand-foreground">
              {label}
              {required && <span className="text-brand-danger ml-1">*</span>}
            </label>
            <select
              required={required}
              className="w-full px-3 py-2 border border-brand-border rounded-[3px] bg-brand-surface text-brand-foreground focus:outline-none focus:ring-1 focus:ring-brand-primary"
              value={formData[name] || ''}
              onChange={(e) => handleInputChange(name, e.target.value)}
            >
              <option value="">{t('legacy.workflows.taskDetail.selectOption')}</option>
              {options?.map((opt: any) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        );

      case 'checkbox':
        return (
          <div key={name} className="flex items-center space-x-2">
            <input
              type="checkbox"
              id={name}
              className="h-4 w-4 rounded-[2px] border-brand-border text-brand-primary focus:ring-brand-primary"
              checked={formData[name] || false}
              onChange={(e) => handleInputChange(name, e.target.checked)}
            />
            <label htmlFor={name} className="text-sm font-medium text-brand-foreground">
              {label}
            </label>
          </div>
        );

      case 'date':
        return (
          <div key={name} className="space-y-2">
            <label className="text-sm font-medium text-brand-foreground">
              {label}
              {required && <span className="text-brand-danger ml-1">*</span>}
            </label>
            <input
              type="date"
              required={required}
              className="w-full px-3 py-2 border border-brand-border rounded-[3px] bg-brand-surface text-brand-foreground focus:outline-none focus:ring-1 focus:ring-brand-primary"
              value={formData[name] || ''}
              onChange={(e) => handleInputChange(name, e.target.value)}
            />
          </div>
        );

      default:
        return null;
    }
  };

  if (isLoading) {
    return (
      <ProtectedRoute>
        <div className="p-6">
          <Card>
            <CardContent className="p-8 text-center">
              <Loader2 className="h-8 w-8 animate-spin mx-auto mb-4" />
              <p className="text-brand-muted">{t('legacy.workflows.taskDetail.loading')}</p>
            </CardContent>
          </Card>
        </div>
      </ProtectedRoute>
    );
  }

  if (!task) {
    return (
      <ProtectedRoute>
        <div className="p-6">
          <Card>
            <CardContent className="p-8 text-center">
              <p className="text-brand-muted">{t('legacy.workflows.taskDetail.notFound')}</p>
              <Link href="/workflows/tasks">
                <Button variant="outline" className="mt-4">
                  {t('legacy.workflows.taskDetail.backToTasks')}
                </Button>
              </Link>
            </CardContent>
          </Card>
        </div>
      </ProtectedRoute>
    );
  }

  const isCompleted = task.status === 'COMPLETED' || task.status === 'CANCELLED';

  return (
    <ProtectedRoute>
      <div className="p-6 space-y-6">
        {/* Header */}
        <div className="flex items-center gap-4">
          <Link href="/workflows/tasks">
            <Button variant="outline" size="sm">
              <ArrowLeft className="h-4 w-4 mr-2" />
              {t('legacy.workflows.taskDetail.back')}
            </Button>
          </Link>
          <div className="flex-1">
            <h1 className="text-3xl font-bold tracking-tight">{task.title}</h1>
            <p className="text-sm text-brand-muted mt-1">
              {t('legacy.workflows.taskDetail.workflow', { name: task.execution.workflow.name })}
            </p>
          </div>
          <Badge
            variant={
              task.status === 'COMPLETED'
                ? 'success'
                : task.status === 'CANCELLED'
                ? 'secondary'
                : 'warning'
            }
          >
            {task.status}
          </Badge>
        </div>

        {/* Task Details */}
        <Card>
          <CardHeader>
            <CardTitle>{t('legacy.workflows.taskDetail.information')}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {task.description && (
              <div>
                <p className="text-sm font-medium text-brand-muted mb-1">
                  {t('legacy.workflows.taskDetail.description')}
                </p>
                <p className="text-sm">{task.description}</p>
              </div>
            )}

            <div className="grid grid-cols-2 gap-4">
              {task.assignee && (
                <div>
                  <p className="text-sm font-medium text-brand-muted mb-1">
                    {t('legacy.workflows.taskDetail.assignedTo')}
                  </p>
                  <p className="text-sm">{task.assignee.name || task.assignee.email}</p>
                </div>
              )}

              <div>
                <p className="text-sm font-medium text-brand-muted mb-1">
                  {t('legacy.workflows.taskDetail.created')}
                </p>
                <p className="text-sm font-mono">
                  {new Date(task.createdAt).toLocaleString()}
                </p>
              </div>

              {task.dueDate && (
                <div>
                  <p className="text-sm font-medium text-brand-muted mb-1">
                    {t('legacy.workflows.taskDetail.dueDate')}
                  </p>
                  <p className="text-sm text-brand-danger font-mono">
                    {new Date(task.dueDate).toLocaleString()}
                  </p>
                </div>
              )}

              {task.completedAt && (
                <div>
                  <p className="text-sm font-medium text-brand-muted mb-1">
                    {t('legacy.workflows.taskDetail.completed')}
                  </p>
                  <p className="text-sm font-mono">
                    {new Date(task.completedAt).toLocaleString()}
                  </p>
                </div>
              )}
            </div>
          </CardContent>
        </Card>

        {/* Task Form or Result */}
        {isCompleted ? (
          <Card>
            <CardHeader>
              <CardTitle>{t('legacy.workflows.taskDetail.resultTitle')}</CardTitle>
            </CardHeader>
            <CardContent>
              {task.result ? (
                <pre className="text-xs bg-brand-surface-muted text-brand-foreground p-4 rounded-[3px] border border-brand-border overflow-x-auto font-mono">
                  {JSON.stringify(task.result, null, 2)}
                </pre>
              ) : (
                <p className="text-sm text-brand-muted">{t('legacy.workflows.taskDetail.noResult')}</p>
              )}
            </CardContent>
          </Card>
        ) : (
          <Card>
            <CardHeader>
              <CardTitle>{t('legacy.workflows.taskDetail.completeTaskTitle')}</CardTitle>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSubmit} className="space-y-4">
                {task.formData && typeof task.formData === 'object' && !Array.isArray(task.formData) && (task.formData as any).fields && Array.isArray((task.formData as any).fields) ? (
                  (task.formData as any).fields.map((field: any) => renderFormField(field))
                ) : (
                  <div className="space-y-2">
                    <label className="text-sm font-medium text-brand-foreground">
                      {t('legacy.workflows.taskDetail.notes')}
                    </label>
                    <textarea
                      rows={4}
                      className="w-full px-3 py-2 border border-brand-border rounded-[3px] bg-brand-surface text-brand-foreground placeholder:text-brand-muted focus:outline-none focus:ring-1 focus:ring-brand-primary"
                      value={formData.notes || ''}
                      onChange={(e) => handleInputChange('notes', e.target.value)}
                      placeholder={t('legacy.workflows.taskDetail.notesPlaceholder')}
                    />
                  </div>
                )}

                <div className="flex gap-2 pt-4">
                  <Button
                    type="submit"
                    disabled={isSubmitting}
                    className="flex items-center gap-2"
                  >
                    {isSubmitting ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        {t('legacy.workflows.taskDetail.completing')}
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="h-4 w-4" />
                        {t('legacy.workflows.taskDetail.completeTask')}
                      </>
                    )}
                  </Button>
                  <Link href="/workflows/tasks">
                    <Button type="button" variant="outline">
                      {t('common.actions.cancel')}
                    </Button>
                  </Link>
                </div>
              </form>
            </CardContent>
          </Card>
        )}

        {/* Execution Context */}
        <Card>
          <CardHeader>
            <CardTitle>{t('legacy.workflows.taskDetail.executionContext')}</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              <div>
                <p className="text-sm font-medium text-brand-muted mb-1">
                  {t('legacy.workflows.taskDetail.executionId')}
                </p>
                <p className="text-sm font-mono">{task.executionId}</p>
              </div>
              <div>
                <p className="text-sm font-medium text-brand-muted mb-1">
                  {t('legacy.workflows.taskDetail.nodeId')}
                </p>
                <p className="text-sm font-mono">{task.nodeId}</p>
              </div>
              <div>
                <p className="text-sm font-medium text-brand-muted mb-1">
                  {t('legacy.workflows.taskDetail.workflowId')}
                </p>
                <p className="text-sm font-mono">{task.execution.workflow.id}</p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>
    </ProtectedRoute>
  );
}
