import { z } from 'zod';
import { crmProtectedProcedure, createTRPCRouter } from '../../trpc/trpc';
import { SmartTriggersService } from './smart-triggers.service';
import { Injectable } from '@nestjs/common';

const leadScoringInputSchema = z.object({
  leadId: z.string(),
});

const behavioralTriggerInputSchema = z.object({
  entityType: z.enum(['lead', 'contact', 'deal']),
  entityId: z.string(),
  events: z.array(
    z.object({
      type: z.string(),
      timestamp: z.date(),
      metadata: z.record(z.string(), z.any()).optional(),
    })
  ),
});

const anomalyDetectionInputSchema = z.object({
  metricType: z.enum(['lead_conversion', 'deal_value', 'response_time', 'activity_count']),
  timeWindow: z.enum(['day', 'week', 'month']),
});

@Injectable()
export class SmartTriggersRouter {
  constructor(private smartTriggersService: SmartTriggersService) { }

  smartTriggersRouter = createTRPCRouter({
    scoreLeadAutomatically: crmProtectedProcedure
      .input(leadScoringInputSchema)
      .mutation(async ({ input, ctx }) => {
        return this.smartTriggersService.scoreLeadAutomatically({
          leadId: input.leadId,
          tenantId: ctx.tenant.id,
        });
      }),

    detectBehavioralTrigger: crmProtectedProcedure
      .input(behavioralTriggerInputSchema)
      .mutation(async ({ input, ctx }) => {
        return this.smartTriggersService.detectBehavioralTrigger({
          entityType: input.entityType,
          entityId: input.entityId,
          tenantId: ctx.tenant.id,
          events: input.events,
        });
      }),

    detectAnomalies: crmProtectedProcedure
      .input(anomalyDetectionInputSchema)
      .query(async ({ input, ctx }) => {
        return this.smartTriggersService.detectAnomalies({
          metricType: input.metricType,
          tenantId: ctx.tenant.id,
          timeWindow: input.timeWindow,
        });
      }),
  });
}
