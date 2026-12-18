import { z } from 'zod';
// Enum local alinhado ao schema Prisma (TaskStatus: TODO, IN_PROGRESS, BLOCKED, DONE)
export const TaskStatusSchema = z.enum(['TODO', 'IN_PROGRESS', 'BLOCKED', 'DONE']);

export const TaskSchema = z.object({
  id: z.string(),
  title: z.string().min(2),
  description: z.string().nullable().optional(),
  status: TaskStatusSchema,
  assigneeId: z.string().nullable(),
  dueDate: z.date().nullable(),
  tenantId: z.string(),
  leadId: z.string().nullable().optional(),
  dealId: z.string().nullable().optional(),
  pipelineStageId: z.string().nullable().optional(),
  createdAt: z.date(),
  updatedAt: z.date(),
});

export type Task = z.infer<typeof TaskSchema>;

export const CreateTaskSchema = TaskSchema.omit({
  id: true,
  createdAt: true,
  updatedAt: true,
  tenantId: true,
}).extend({ 
  tenantId: z.string().optional(),
  assigneeId: z.string().nullable().optional(),
  dueDate: z.coerce.date().nullable().optional(),
});

export type CreateTaskInput = z.infer<typeof CreateTaskSchema>;

export const UpdateTaskSchema = CreateTaskSchema.omit({ tenantId: true }).partial();

export type UpdateTaskInput = z.infer<typeof UpdateTaskSchema>;

export const TaskIdSchema = z.object({
  id: z.string(),
});

export type TaskIdInput = z.infer<typeof TaskIdSchema>;

export const UpdateTaskParamsSchema = z.object({
  id: z.string(),
  data: UpdateTaskSchema,
});

export type UpdateTaskParamsInput = z.infer<typeof UpdateTaskParamsSchema>;
