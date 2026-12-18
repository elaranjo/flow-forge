import { z } from 'zod';
import { crmProtectedProcedure, t } from '../../trpc/trpc';
import { CompaniesService } from './companies.service';
import { createCompanySchema, updateCompanySchema } from './companies.dto';
import { resolveLocale } from '../../utils/i18n';

export const companiesRouter = (companiesService: CompaniesService) =>
  t.router({
    list: crmProtectedProcedure.query(async ({ ctx }) => {
      return companiesService.findAll(ctx.tenant.id);
    }),

    getById: crmProtectedProcedure
      .input(z.object({ id: z.string() }))
      .query(async ({ input, ctx }) => {
        return companiesService.findOne(input.id, ctx.tenant.id);
      }),

    create: crmProtectedProcedure
      .input(z.unknown())
      .mutation(async ({ input, ctx }) => {
        const locale = resolveLocale(ctx.req);
        const parsed = createCompanySchema(locale).parse(input);
        return companiesService.create(parsed, ctx.tenant.id);
      }),

    update: crmProtectedProcedure
      .input(
        z.object({
          id: z.string(),
          data: z.unknown(),
        }),
      )
      .mutation(async ({ input, ctx }) => {
        const locale = resolveLocale(ctx.req);
        const parsedData = updateCompanySchema(locale).parse(input.data);
        return companiesService.update(input.id, parsedData, ctx.tenant.id);
      }),

    delete: crmProtectedProcedure
      .input(z.object({ id: z.string() }))
      .mutation(async ({ input, ctx }) => {
        return companiesService.delete(input.id, ctx.tenant.id);
      }),
  });
