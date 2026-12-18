import { createTRPCRouter, protectedProcedure } from '../../trpc/trpc';
import { DashboardPeriodSchema } from './dashboard.dto';
import type { DashboardService } from './dashboard.service';
import { z } from 'zod';

export const createDashboardRouter = (dashboardService: DashboardService) =>
  createTRPCRouter({
    getMetrics: protectedProcedure
      .input(DashboardPeriodSchema.optional())
      .query(({ input, ctx }) => 
        dashboardService.getMetrics(input, ctx.tenant?.id ?? null)
      ),
    
    getRecentActivities: protectedProcedure
      .input(z.object({ limit: z.number().optional() }).optional())
      .query(({ input, ctx }) => 
        dashboardService.getRecentActivities(input?.limit, ctx.tenant?.id ?? null)
      ),
  });

export type DashboardRouter = ReturnType<typeof createDashboardRouter>;
