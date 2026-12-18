import { createTRPCRouter, crmProtectedProcedure, tenantGuard } from '../../trpc/trpc';
import {
  CreateTaskSchema,
  TaskIdSchema,
  UpdateTaskParamsSchema,
} from './tasks.dto';
import type {
  CreateTaskInput,
  TaskIdInput,
  UpdateTaskParamsInput,
} from './tasks.dto';
import type { TasksService } from './tasks.service';

export const createTasksRouter = (tasksService: TasksService) =>
  createTRPCRouter({
    list: crmProtectedProcedure.use(tenantGuard).query(({ ctx }) => tasksService.list(ctx.tenant.id)),
    get: crmProtectedProcedure.use(tenantGuard)
      .input(TaskIdSchema)
      .query(({ input, ctx }) => tasksService.get(input, ctx.tenant.id)),
    getById: crmProtectedProcedure.use(tenantGuard)
      .input(TaskIdSchema)
      .query(({ input, ctx }) => tasksService.get(input, ctx.tenant.id)),
    create: crmProtectedProcedure.use(tenantGuard)
      .input(CreateTaskSchema)
      .mutation(({ input, ctx }) => tasksService.create(input, ctx.tenant.id)),
    update: crmProtectedProcedure.use(tenantGuard)
      .input(UpdateTaskParamsSchema)
      .mutation(({ input, ctx }) => tasksService.update(input, ctx.tenant.id)),
    remove: crmProtectedProcedure.use(tenantGuard)
      .input(TaskIdSchema)
      .mutation(({ input, ctx }) => tasksService.remove(input, ctx.tenant.id)),
    
    // SLA Tracking
    checkSlaViolations: crmProtectedProcedure.use(tenantGuard)
      .mutation(({ ctx }) => {
        if (!ctx.tenant?.id) throw new Error('Tenant ID required');
        return tasksService.checkSlaViolations(ctx.tenant.id);
      }),
    getOverdueTasks: crmProtectedProcedure.use(tenantGuard)
      .query(({ ctx }) => {
        if (!ctx.tenant?.id) throw new Error('Tenant ID required');
        return tasksService.getOverdueTasks(ctx.tenant.id);
      }),
  });
