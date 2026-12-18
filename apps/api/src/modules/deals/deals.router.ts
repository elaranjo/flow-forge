import { createTRPCRouter, crmProtectedProcedure, crmProcedure } from '../../trpc/trpc';
import {
  CreateDealSchema,
  DealIdSchema,
  UpdateDealParamsSchema,
  FilterDealsSchema,
  BulkUpdateDealsSchema,
  ConvertLeadToDealSchema,
} from './deals.dto';
import type {
  CreateDealInput,
  DealIdInput,
  UpdateDealParamsInput,
  FilterDealsInput,
  BulkUpdateDealsInput,
  ConvertLeadToDealInput,
} from './deals.dto';
import type { DealsService } from './deals.service';

export const createDealsRouter = (dealsService: DealsService) =>
  createTRPCRouter({
    list: crmProcedure.query(({ ctx }) => dealsService.list(ctx.tenant?.id ?? null)),
    filter: crmProcedure
      .input(FilterDealsSchema)
      .query(({ input, ctx }) => dealsService.filter(input, ctx.tenant?.id ?? null)),
    get: crmProcedure
      .input(DealIdSchema)
      .query(({ input, ctx }) => dealsService.get(input, ctx.tenant?.id ?? null)),
    getById: crmProcedure
      .input(DealIdSchema)
      .query(({ input, ctx }) => dealsService.get(input, ctx.tenant?.id ?? null)),
    create: crmProtectedProcedure
      .input(CreateDealSchema)
      .mutation(({ input, ctx }) => dealsService.create(input, ctx.tenant?.id ?? null, ctx.user?.id)),
    update: crmProtectedProcedure
      .input(UpdateDealParamsSchema)
      .mutation(({ input, ctx }) => dealsService.update(input, ctx.tenant?.id ?? null, ctx.user?.id)),
    remove: crmProtectedProcedure
      .input(DealIdSchema)
      .mutation(({ input, ctx }) => dealsService.remove(input, ctx.tenant?.id ?? null, ctx.user?.id)),
    bulkUpdate: crmProtectedProcedure
      .input(BulkUpdateDealsSchema)
      .mutation(({ input, ctx }) => dealsService.bulkUpdate(input, ctx.tenant?.id ?? null, ctx.user?.id)),
    convertLeadToDeal: crmProtectedProcedure
      .input(ConvertLeadToDealSchema)
      .mutation(({ input, ctx }) => dealsService.convertLeadToDeal(input, ctx.tenant?.id ?? null, ctx.user?.id)),
  });
