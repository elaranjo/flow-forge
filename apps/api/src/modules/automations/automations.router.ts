import { createTRPCRouter, crmProtectedProcedure, crmProcedure } from '../../trpc/trpc';
import { z } from 'zod';
import { CreateAutomationSchema, UpdateAutomationSchema } from './automations.dto';
import type { AutomationsService } from './automations.service';

export const createAutomationsRouter = (automationsService: AutomationsService) =>
  createTRPCRouter({
    create: crmProtectedProcedure
      .input(CreateAutomationSchema)
      .mutation(({ input, ctx }) =>
        automationsService.create(input, ctx.tenant?.id ?? null),
      ),

    list: crmProcedure.query(({ ctx }) =>
      automationsService.list(ctx.tenant?.id ?? null),
    ),

    getById: crmProcedure
      .input(z.object({ id: z.string() }))
      .query(({ input, ctx }) =>
        automationsService.getById(input.id, ctx.tenant?.id ?? null),
      ),

    update: crmProtectedProcedure
      .input(z.object({ id: z.string(), data: UpdateAutomationSchema }))
      .mutation(({ input, ctx }) =>
        automationsService.update(input.id, input.data, ctx.tenant?.id ?? null),
      ),

    delete: crmProtectedProcedure
      .input(z.object({ id: z.string() }))
      .mutation(({ input, ctx }) =>
        automationsService.delete(input.id, ctx.tenant?.id ?? null),
      ),

    trigger: crmProtectedProcedure
      .input(z.object({ automationId: z.string(), dealId: z.string() }))
      .mutation(({ input, ctx }) => {
        if (!ctx.tenant?.id) throw new Error('Tenant ID required');
        return automationsService.executeAutomation(input.automationId, input.dealId, ctx.tenant.id);
      }),
  });

export type AutomationsRouter = ReturnType<typeof createAutomationsRouter>;
