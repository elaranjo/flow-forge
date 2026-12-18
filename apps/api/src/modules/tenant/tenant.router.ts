import { z } from 'zod';
import { TenantPlan } from '@prisma/client';
import { createTRPCRouter, protectedProcedure, tenantGuard, advancedProtectedProcedure } from '../../trpc/trpc';

type Lang = 'en' | 'pt';

const resolveLang = (ctx: { tenant: any | null; user: any | null }): Lang => {
  const lang = ctx.tenant?.language ?? ctx.user?.language;
  return lang === 'pt' ? 'pt' : 'en';
};

const tenantMessages = {
  tenantNotFound: {
    en: 'Tenant not found in context',
    pt: 'Tenant não encontrado no contexto',
  },
  invalidDomain: {
    en: 'Invalid domain format',
    pt: 'Formato de domínio inválido',
  },
  domainNotFound: {
    en: 'Domain not found for tenant',
    pt: 'Domínio não encontrado para o tenant',
  },
};

export const tenantRouter = createTRPCRouter({
  getTenant: protectedProcedure
    .use(tenantGuard)
    .query(({ ctx }) => {
      // ctx.tenant e ctx.user já vêm filtrados pelo tenantGuard
      return {
        tenant: ctx.tenant,
        userRole: ctx.user?.role ?? null,
        userLanguage: ctx.user?.language ?? null,
      };
    }),

  updateBranding: protectedProcedure
    .use(tenantGuard)
    .input(
      z.object({
        name: z.string().min(1),
        logoUrl: z.string().url().nullable().optional(),
        theme: z.record(z.string(), z.string()).default({}),
        botName: z.string().trim().min(1).max(80).optional().or(z.literal('')).nullable(),
        botTemperament: z.string().trim().min(1).max(200).optional().or(z.literal('')).nullable(),
        botTone: z.string().trim().min(1).max(200).optional().or(z.literal('')).nullable(),
        companyOverview: z.string().trim().max(1500).optional().or(z.literal('')).nullable(),
        defaultLanguage: z.enum(['pt', 'en']).optional(),
        businessHours: z.array(
          z.object({
            dayOfWeek: z.number().min(0).max(6),
            active: z.boolean(),
            intervals: z.array(
              z.object({
                id: z.string().optional(),
                start: z.string(),
                end: z.string(),
              })
            ),
          })
        ).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const lang = resolveLang(ctx);

      if (!ctx.tenant) {
        throw new Error(tenantMessages.tenantNotFound[lang]);
      }

      const isEssentialPlan = ctx.tenant.plan === TenantPlan.ESSENTIAL;

      const updateData: Record<string, unknown> = {
        name: input.name,
      };

      if (!isEssentialPlan) {
        updateData.logoUrl = input.logoUrl ?? null;
        updateData.theme = input.theme;
      }

      updateData.botName = input.botName?.trim() ? input.botName.trim() : null;
      updateData.botTemperament = input.botTemperament?.trim() ? input.botTemperament.trim() : null;
      updateData.botTone = input.botTone?.trim() ? input.botTone.trim() : null;
      updateData.companyOverview = input.companyOverview?.trim() ? input.companyOverview.trim() : null;

      if (input.defaultLanguage !== undefined) {
        updateData.language = input.defaultLanguage;
      }

      if (input.businessHours !== undefined) {
        updateData.businessHours = input.businessHours;
      }

      const updated = await ctx.prisma.tenant.update({
        where: { id: ctx.tenant.id },
        data: updateData,
      });

      return updated;
    }),

  getDomains: advancedProtectedProcedure
    .use(tenantGuard)
    .query(async ({ ctx }) => {
      const lang = resolveLang(ctx);

      if (!ctx.tenant) {
        throw new Error(tenantMessages.tenantNotFound[lang]);
      }

      const domains = await ctx.prisma.tenantDomain.findMany({
        where: { tenantId: ctx.tenant.id },
        orderBy: { createdAt: 'asc' },
      });

      return domains;
    }),

  addDomain: advancedProtectedProcedure
    .use(tenantGuard)
    .input(
      z.object({
        domain: z.string().min(1),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const lang = resolveLang(ctx);

      if (!ctx.tenant) {
        throw new Error(tenantMessages.tenantNotFound[lang]);
      }

      if (!/^[a-z0-9.-]+$/i.test(input.domain)) {
        throw new Error(tenantMessages.invalidDomain[lang]);
      }

      const created = await ctx.prisma.tenantDomain.create({
        data: {
          tenantId: ctx.tenant.id,
          domain: input.domain.toLowerCase(),
        },
      });

      return created;
    }),

  removeDomain: advancedProtectedProcedure
    .use(tenantGuard)
    .input(z.object({ id: z.string().min(1) }))
    .mutation(async ({ ctx, input }) => {
      const lang = resolveLang(ctx);

      if (!ctx.tenant) {
        throw new Error(tenantMessages.tenantNotFound[lang]);
      }

      const existing = await ctx.prisma.tenantDomain.findFirst({
        where: { id: input.id, tenantId: ctx.tenant.id },
      });

      if (!existing) {
        throw new Error(tenantMessages.domainNotFound[lang]);
      }

      const removed = await ctx.prisma.tenantDomain.delete({ where: { id: input.id } });
      return removed;
    }),
});

export type TenantRouter = typeof tenantRouter;
