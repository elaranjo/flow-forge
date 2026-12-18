import { TRPCError } from '@trpc/server';
import { createTRPCRouter, protectedProcedure } from '../../trpc/trpc';
import { resolveLocale } from '../../utils/i18n';
import { ServicesService } from './services.service';
import {
  ListServicesInputSchema,
  ListServicesOutputSchema,
  GetServiceInputSchema,
  GetServiceOutputSchema,
  CreateServiceInputSchema,
  CreateServiceOutputSchema,
  UpdateServiceInputSchema,
  UpdateServiceOutputSchema,
  DeleteServiceInputSchema,
  DeleteServiceOutputSchema,
  ToggleActiveInputSchema,
  ToggleActiveOutputSchema,
} from './services-router.types';

/**
 * Mensagens de erro para o router
 */
const errorMessages = {
  unauthorized: {
    en: 'Unauthorized access',
    pt: 'Acesso não autorizado',
  },
  tenantRequired: {
    en: 'Tenant is required',
    pt: 'Tenant é obrigatório',
  },
};

/**
 * Cria o router de serviços
 */
export const createServicesRouter = (servicesService: ServicesService) => {
  return createTRPCRouter({
    /**
     * Lista todos os serviços do tenant
     */
    list: protectedProcedure
      .input(ListServicesInputSchema.optional())
      .output(ListServicesOutputSchema)
      .query(async ({ ctx, input }) => {
        if (!ctx.tenant) {
          throw new TRPCError({
            code: 'UNAUTHORIZED',
            message: errorMessages.unauthorized.en,
          });
        }

        return servicesService.list({
          tenantId: ctx.tenant.id,
          input,
        });
      }),

    /**
     * Obtém um serviço específico
     */
    get: protectedProcedure
      .input(GetServiceInputSchema)
      .output(GetServiceOutputSchema)
      .query(async ({ ctx, input }) => {
        if (!ctx.tenant) {
          throw new TRPCError({
            code: 'UNAUTHORIZED',
            message: errorMessages.unauthorized.en,
          });
        }

        return servicesService.get({
          tenantId: ctx.tenant.id,
          input,
        });
      }),

    /**
     * Cria um novo serviço
     */
    create: protectedProcedure
      .input(CreateServiceInputSchema)
      .output(CreateServiceOutputSchema)
      .mutation(async ({ ctx, input }) => {
        if (!ctx.tenant) {
          throw new TRPCError({
            code: 'UNAUTHORIZED',
            message: errorMessages.unauthorized.en,
          });
        }

        const locale = resolveLocale(ctx.req);
        return servicesService.create({
          tenantId: ctx.tenant.id,
          input,
          locale,
        });
      }),

    /**
     * Atualiza um serviço existente
     */
    update: protectedProcedure
      .input(UpdateServiceInputSchema)
      .output(UpdateServiceOutputSchema)
      .mutation(async ({ ctx, input }) => {
        if (!ctx.tenant) {
          throw new TRPCError({
            code: 'UNAUTHORIZED',
            message: errorMessages.unauthorized.en,
          });
        }

        const locale = resolveLocale(ctx.req);
        return servicesService.update({
          tenantId: ctx.tenant.id,
          input,
          locale,
        });
      }),

    /**
     * Deleta um serviço
     */
    delete: protectedProcedure
      .input(DeleteServiceInputSchema)
      .output(DeleteServiceOutputSchema)
      .mutation(async ({ ctx, input }) => {
        if (!ctx.tenant) {
          throw new TRPCError({
            code: 'UNAUTHORIZED',
            message: errorMessages.unauthorized.en,
          });
        }

        return servicesService.delete({
          tenantId: ctx.tenant.id,
          input,
        });
      }),

    /**
     * Alterna o status ativo/inativo de um serviço
     */
    toggleActive: protectedProcedure
      .input(ToggleActiveInputSchema)
      .output(ToggleActiveOutputSchema)
      .mutation(async ({ ctx, input }) => {
        if (!ctx.tenant) {
          throw new TRPCError({
            code: 'UNAUTHORIZED',
            message: errorMessages.unauthorized.en,
          });
        }

        return servicesService.toggleActive({
          tenantId: ctx.tenant.id,
          input,
        });
      }),
  });
};
