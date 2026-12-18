import { proxyActivities } from '@temporalio/workflow';
import type * as activities from '../activities';

const { log, sendNotification } = proxyActivities<typeof activities>({
  startToCloseTimeout: '1 minute',
});

export interface TaskReminderInput {
  taskId: string;
  taskTitle: string;
  tenantId?: string;
  assigneeEmail?: string;
  dueDate?: string;
}

export async function taskReminder(input: TaskReminderInput): Promise<{ success: boolean }> {
  const { taskId, taskTitle, tenantId, assigneeEmail, dueDate } = input;

  await log(`[taskReminder] Reminder for task: ${taskTitle} (${taskId})`, {
    tenantId: tenantId ?? null,
  });

  await sendNotification(
    {
      type: 'TASK_REMINDER',
      title: `Lembrete de tarefa: ${taskTitle}`,
      message: `A tarefa "${taskTitle}" está próxima do vencimento${dueDate ? ` (${dueDate})` : ''}.`,
      channel: 'inbox',
      priority: 'medium',
      recipients: assigneeEmail ? [assigneeEmail] : undefined,
    },
    tenantId,
  );

  await log(`[taskReminder] Reminder sent for task ${taskTitle}`, { tenantId: tenantId ?? null });

  return { success: true };
}
