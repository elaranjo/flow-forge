'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { CheckCircle2, Circle, Clock, AlertCircle } from 'lucide-react';
import { 
  Filters, 
  type FilterValue,
  KanbanBoard,
  KanbanColumn,
  KanbanCard,
  KanbanEmptyState,
  useToast,
} from '@flowforge/ui';
import { ProtectedRoute } from '../../components/auth/protected-route';
import { PermissionGate } from '../../components/auth/permission-gate';
import { trpc } from '../../lib/trpc';
import { CreateTaskDialog } from '../../components/crm/create-task-dialog';
import { useI18n } from '@/providers/i18n-provider';

const filterOptionConfig = [
  {
    id: 'status',
    labelKey: 'tasks.filters.status',
    type: 'select' as const,
    options: [
      { value: 'TODO', labelKey: 'tasks.statuses.TODO' },
      { value: 'IN_PROGRESS', labelKey: 'tasks.statuses.IN_PROGRESS' },
      { value: 'BLOCKED', labelKey: 'tasks.statuses.BLOCKED' },
      { value: 'DONE', labelKey: 'tasks.statuses.DONE' },
    ],
  },
  {
    id: 'search',
    labelKey: 'tasks.filters.search',
    type: 'text' as const,
    placeholderKey: 'tasks.filters.searchPlaceholder',
  },
  {
    id: 'dueDate',
    labelKey: 'tasks.filters.dueDate',
    type: 'daterange' as const,
  },
] as const;

type TaskFilterOption = (typeof filterOptionConfig)[number];

const taskStatusConfig = [
  { 
    key: 'TODO', 
    icon: Circle, 
    color: 'bg-gray-100 text-gray-700',
    iconColor: 'text-gray-400'
  },
  { 
    key: 'IN_PROGRESS', 
    icon: Clock, 
    color: 'bg-blue-100 text-blue-700',
    iconColor: 'text-blue-600'
  },
  { 
    key: 'BLOCKED', 
    icon: AlertCircle, 
    color: 'bg-red-100 text-red-700',
    iconColor: 'text-red-600'
  },
  { 
    key: 'DONE', 
    icon: CheckCircle2, 
    color: 'bg-green-100 text-green-700',
    iconColor: 'text-green-600'
  },
] as const;

export default function TasksPage() {
  const router = useRouter();
  const { toast } = useToast();
  const [filters, setFilters] = useState<FilterValue>({});
  const [draggedTaskId, setDraggedTaskId] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [dragOverColumn, setDragOverColumn] = useState<string | null>(null);
  
  const { data: tasks, isLoading } = trpc.tasks.list.useQuery();
  const utils = trpc.useUtils();
  const { t } = useI18n();

  const filterOptions = useMemo(
    () =>
      filterOptionConfig.map((option) => {
        const { labelKey, ...rest } = option;
        const translated = {
          ...rest,
          label: t(labelKey),
          options: option.type === 'select' ? option.options.map(({ labelKey: childKey, ...childRest }) => ({
            ...childRest,
            label: t(childKey),
          })) : undefined,
        };
        if (option.type === 'text') {
          return {
            ...translated,
            placeholder: t(option.placeholderKey),
          };
        }
        return translated as TaskFilterOption & { label: string; options?: Array<{ value: string; label: string }> };
      }),
    [t],
  );

  const taskStatuses = useMemo(
    () =>
      taskStatusConfig.map((status) => ({
        ...status,
        label: t(`tasks.statuses.${status.key}`),
      })),
    [t],
  );
  
  const updateTask = trpc.tasks.update.useMutation({
    onSuccess: () => {
      utils.tasks.list.invalidate();
      toast({
        variant: "success",
        title: t("tasks.board.updateSuccess"),
        description: t("tasks.board.updateDescription"),
      });
    },
    onError: (error: any) => {
      toast({
        variant: "error",
        title: t("tasks.board.updateError"),
        description: error.message,
      });
    },
  });

  const handleDragStart = (taskId: string) => {
    setDraggedTaskId(taskId);
    setIsDragging(true);
  };

  const handleDragEnd = () => {
    setDraggedTaskId(null);
    setIsDragging(false);
    setDragOverColumn(null);
  };

  const handleDragOver = (columnId: string) => {
    setDragOverColumn(columnId);
  };

  const handleDrop = (newStatus: string) => {
    if (!draggedTaskId) return;
    
    const task = tasks?.find((t: any) => t.id === draggedTaskId);
    if (!task || task.status === newStatus) return;

    updateTask.mutate({
      id: draggedTaskId,
      data: { status: newStatus as any },
    });
    
    setDragOverColumn(null);
  };

  // Apply filters
  const filteredTasks = tasks?.filter((task) => {
    if (filters.status && task.status !== filters.status) return false;
    if (filters.search) {
      const searchTerm = (filters.search as string).toLowerCase();
      if (
        !task.title.toLowerCase().includes(searchTerm) &&
        !task.description?.toLowerCase().includes(searchTerm)
      ) {
        return false;
      }
    }
    if (filters.dueDate && typeof filters.dueDate === 'object' && task.dueDate) {
      const dateRange = filters.dueDate as { from?: string; to?: string };
      const taskDate = new Date(task.dueDate);
      if (dateRange.from && taskDate < new Date(dateRange.from)) return false;
      if (dateRange.to && taskDate > new Date(dateRange.to)) return false;
    }
    return true;
  });


  return (
    <ProtectedRoute>
      <div className="flex flex-col h-[calc(100vh-4rem)] w-full p-4 space-y-4">
        {/* Header */}
        <div className="flex items-center justify-between flex-shrink-0">
          <div>
            <h1 className="text-3xl font-bold">{t("tasks.title")}</h1>
            <p className="text-brand-muted mt-1">{t("tasks.description")}</p>
          </div>
          <PermissionGate permission="tasks.create">
            <CreateTaskDialog />
          </PermissionGate>
        </div>

        {/* Filters */}
        <div className="flex-shrink-0">
          <Filters
            options={filterOptions}
            values={filters}
            onChange={setFilters}
            onClear={() => setFilters({})}
          />
        </div>

        {/* Tasks Kanban */}
        {isLoading ? (
          <div className="text-center py-12">{t("tasks.loading")}</div>
        ) : (
          <KanbanBoard>
            {taskStatuses.map((status) => {
              const StatusIcon = status.icon;
              const statusTasks = filteredTasks?.filter((t) => t.status === status.key) || [];
              
              return (
                <KanbanColumn
                  key={status.key}
                  title={status.label}
                  count={statusTasks.length}
                  color={status.color}
                  columnId={status.key}
                  onDrop={handleDrop}
                  onDragOver={() => handleDragOver(status.key)}
                  className={dragOverColumn === status.key ? 'bg-accent/40' : ''}
                >
                  {statusTasks.map((task: any) => (
                    <KanbanCard
                      key={task.id}
                      onClick={() => router.push(`/tasks/${task.id}`)}
                      onDragStart={() => handleDragStart(task.id)}
                      onDragEnd={handleDragEnd}
                      isDragging={isDragging && draggedTaskId === task.id}
                    >
                      <div className="space-y-2">
                        <div className="flex items-center gap-2">
                          <StatusIcon className={`w-4 h-4 ${status.iconColor}`} />
                          <div className="font-medium text-sm">{task.title}</div>
                        </div>
                        {task.description && (
                          <p className="text-xs text-brand-muted line-clamp-2">
                            {task.description}
                          </p>
                        )}
                        <div className="flex items-center justify-between text-xs">
                          {task.dueDate && (
                            <span className="text-brand-muted">
                              {new Date(task.dueDate).toLocaleDateString('pt-BR')}
                            </span>
                          )}
                          {task.assignee && (
                            <span className="text-brand-muted">
                              {task.assignee.name}
                            </span>
                          )}
                        </div>
                        {(task.lead || task.deal) && (
                          <div className="flex gap-1 flex-wrap">
                            {task.lead && (
                              <span className="text-xs px-2 py-0.5 rounded bg-blue-100 text-blue-700">
                                {t("crm.leads.entity")}
                              </span>
                            )}
                            {task.deal && (
                              <span className="text-xs px-2 py-0.5 rounded bg-green-100 text-green-700">
                                {t("crm.deals.entity")}
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                    </KanbanCard>
                ))}
                {statusTasks.length === 0 && (
                  <KanbanEmptyState message={t("tasks.board.noTasks")} />
                )}
              </KanbanColumn>
            );
          })}
          </KanbanBoard>
        )}
      </div>
    </ProtectedRoute>
  );
}
