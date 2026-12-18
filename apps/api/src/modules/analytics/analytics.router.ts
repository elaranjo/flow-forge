import { createTRPCRouter, crmProtectedProcedure } from '../../trpc/trpc';
import { TRPCError } from '@trpc/server';
import { z } from 'zod';
import type { AnalyticsService } from './analytics.service';
import { DealCurrencySchema, IsoCurrencyCodeSchema } from '../deals/deals.dto';

const metricFilterShape = z.object({
  ownerId: z.string().optional(),
  pipelineId: z.string().optional(),
  currencyCode: IsoCurrencyCodeSchema.optional(),
  closePeriodStart: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  closePeriodEnd: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  freshnessDays: z.number().int().min(1).max(365).optional(),
  completeness: z.enum(['ALL', 'COMPLETE', 'INCOMPLETE']).optional(),
});
const metricFilters = metricFilterShape.optional();
const closedOutcomeFilters = metricFilterShape.extend({
  limit: z.number().int().min(1).max(500).optional(),
  offset: z.number().int().nonnegative().optional(),
}).optional();

export const createAnalyticsRouter = (analyticsService: AnalyticsService) =>
  createTRPCRouter({
    getRevenueSetup: crmProtectedProcedure.query(({ ctx }) =>
      analyticsService.getRevenueSetup(ctx.tenant?.id ?? ''),
    ),

    updateRevenueSettings: crmProtectedProcedure
      .input(z.object({
        reportingTimezone: z.string().min(1).max(100).optional(),
        defaultCurrencyCode: DealCurrencySchema.optional(),
      }))
      .mutation(({ input, ctx }) => {
        if (!['ROOT', 'ADMIN', 'MANAGER'].includes(ctx.user?.role ?? '')) {
          throw new TRPCError({ code: 'FORBIDDEN', message: 'Tenant manager permissions are required.' });
        }
        return analyticsService.updateRevenueSettings(ctx.tenant?.id ?? '', input);
      }),

    resolveLegacyDealCurrency: crmProtectedProcedure
      .input(z.object({ currencyCode: IsoCurrencyCodeSchema, confirmLegacyResolution: z.literal(true) }))
      .mutation(({ input, ctx }) => {
        if (!['ROOT', 'ADMIN', 'MANAGER'].includes(ctx.user?.role ?? '')) {
          throw new TRPCError({ code: 'FORBIDDEN', message: 'Tenant manager permissions are required.' });
        }
        return analyticsService.resolveLegacyDealCurrency(ctx.tenant?.id ?? '', input.currencyCode);
      }),

    updateStageForecastSettings: crmProtectedProcedure
      .input(z.object({
        stageId: z.string(),
        winProbability: z.number().min(0).max(1).optional(),
        agingThresholdDays: z.number().int().positive().nullable().optional(),
      }))
      .mutation(({ input, ctx }) => {
        if (!['ROOT', 'ADMIN', 'MANAGER'].includes(ctx.user?.role ?? '')) {
          throw new TRPCError({ code: 'FORBIDDEN', message: 'Tenant manager permissions are required.' });
        }
        return analyticsService.updateStageForecastSettings(ctx.tenant?.id ?? '', input.stageId, input);
      }),

    upsertRevenueTarget: crmProtectedProcedure
      .input(z.object({
        scope: z.enum(['TENANT', 'PIPELINE', 'OWNER', 'TEAM']),
        pipelineId: z.string().optional(),
        ownerId: z.string().optional(),
        groupId: z.string().optional(),
        periodStart: z.coerce.date(),
        periodEnd: z.coerce.date(),
        amount: z.string().regex(/^\d{1,16}(?:\.\d{1,4})?$/),
        currencyCode: IsoCurrencyCodeSchema,
      }))
      .mutation(({ input, ctx }) => {
        if (!['ROOT', 'ADMIN', 'MANAGER'].includes(ctx.user?.role ?? '')) {
          throw new TRPCError({ code: 'FORBIDDEN', message: 'Tenant manager permissions are required.' });
        }
        if (!ctx.user?.id) throw new TRPCError({ code: 'UNAUTHORIZED' });
        return analyticsService.upsertRevenueTarget(ctx.tenant?.id ?? '', input, ctx.user.id);
      }),

    getPipelineStats: crmProtectedProcedure.query(({ ctx }) =>
      analyticsService.getPipelineStats(ctx.tenant?.id ?? ''),
    ),

    getConversionMetrics: crmProtectedProcedure.query(({ ctx }) =>
      analyticsService.getConversionMetrics(ctx.tenant?.id ?? ''),
    ),

    getCohortMetrics: crmProtectedProcedure
      .input(z.object({
        cohortStart: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
        cohortEnd: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
      }).optional())
      .query(({ input, ctx }) => analyticsService.getCohortMetrics(ctx.tenant?.id ?? '', input)),

    getOperationalMetrics: crmProtectedProcedure.query(({ ctx }) =>
      analyticsService.getOperationalMetrics(ctx.tenant?.id ?? ''),
    ),

    getDataQualityRecords: crmProtectedProcedure.query(({ ctx }) =>
      analyticsService.getDataQualityRecords(ctx.tenant?.id ?? ''),
    ),

    getDealMetrics: crmProtectedProcedure
      .input(metricFilters)
      .query(({ input, ctx }) => analyticsService.getDealMetrics(ctx.tenant?.id ?? '', input)),

    getClosedOutcomeRecords: crmProtectedProcedure
      .input(closedOutcomeFilters)
      .query(({ input, ctx }) => {
        const { limit, offset, ...filters } = input ?? {};
        return analyticsService.getClosedOutcomeRecords(ctx.tenant?.id ?? '', filters, { limit, offset });
      }),

    exportClosedOutcomeCsv: crmProtectedProcedure
      .input(metricFilters)
      .query(({ input, ctx }) => analyticsService.exportClosedOutcomeCsv(ctx.tenant?.id ?? '', input)),

    getOwnerPerformance: crmProtectedProcedure.query(({ ctx }) =>
      analyticsService.getOwnerPerformance(ctx.tenant?.id ?? ''),
    ),

    getForecast: crmProtectedProcedure
      .input(z.object({ months: z.number().min(1).max(12).optional() }))
      .query(({ input, ctx }) =>
        analyticsService.getForecast(ctx.tenant?.id ?? '', input.months),
      ),

    getForecastAccuracy: crmProtectedProcedure.query(({ ctx }) =>
      analyticsService.getForecastAccuracy(ctx.tenant?.id ?? ''),
    ),

    getForecastHistory: crmProtectedProcedure
      .input(z.object({ limit: z.number().int().min(1).max(100).optional() }))
      .query(({ input, ctx }) =>
        analyticsService.getForecastHistory(ctx.tenant?.id ?? '', input.limit),
      ),

    exportForecastHistoryCsv: crmProtectedProcedure
      .input(z.object({ limit: z.number().int().min(1).max(100).optional() }))
      .query(({ input, ctx }) => analyticsService.exportForecastHistoryCsv(ctx.tenant?.id ?? '', input.limit)),
  });

export type AnalyticsRouter = ReturnType<typeof createAnalyticsRouter>;
