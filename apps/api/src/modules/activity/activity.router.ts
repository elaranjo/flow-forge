import { z } from 'zod';
import { protectedProcedure, t } from '../../trpc/trpc';
import { ActivityService } from './activity.service';
import { CreateActivityLogSchema, GetActivityLogsSchema } from './activity.dto';

export const activityRouter = (activityService: ActivityService) =>
  t.router({
    customerTimeline: protectedProcedure
      .input(z.object({
        entityType: z.enum(['CONTACT', 'COMPANY']),
        entityId: z.string().min(1),
        cursor: z.string().optional(),
        limit: z.number().int().min(1).max(100).default(20),
      }))
      .query(({ input, ctx }) => activityService.getCustomerTimeline({ ...input, tenantId: ctx.tenant.id })),

    list: protectedProcedure
      .input(GetActivityLogsSchema)
      .query(async ({ input, ctx }) => {
        return activityService.findAll(input, ctx.tenant.id);
      }),

    getByEntity: protectedProcedure
      .input(
        z.object({
          entityType: z.string(),
          entityId: z.string(),
          limit: z.number().optional(),
        }),
      )
      .query(async ({ input, ctx }) => {
        return activityService.findByEntity(
          input.entityType,
          input.entityId,
          ctx.tenant.id,
          input.limit,
        );
      }),

    create: protectedProcedure
      .input(CreateActivityLogSchema)
      .mutation(async ({ input, ctx }) => {
        return activityService.create(input, ctx.tenant.id);
      }),
  });
