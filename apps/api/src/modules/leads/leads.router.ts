import { TRPCError } from '@trpc/server';
import { createTRPCRouter, crmProtectedProcedure, crmProcedure } from '../../trpc/trpc';
import {
  CreateLeadSchema,
  LeadIdSchema,
  UpdateLeadParamsSchema,
  FilterLeadsSchema,
  BulkUpdateLeadsSchema,
  ConvertLeadToDealSchema,
  ConfirmLeadImportSchema,
  MergeLeadsSchema,
} from './leads.dto';
import type {
  CreateLeadInput,
  LeadIdInput,
  UpdateLeadParamsInput,
  FilterLeadsInput,
  BulkUpdateLeadsInput,
  ConvertLeadToDealInput,
} from './leads.dto';
import type { LeadsService } from './leads.service';
import type { LeadImportService } from './leads.import.service';
import type { LeadMergesService } from './lead-merges.service';
import type { LeadAssignmentService } from './lead-assignment.service';
import { LeadAssignmentPolicyInputSchema } from './lead-assignment.service';
import { LeadImportRequestSchema } from './leads.dto';

export const createLeadsRouter = (leadsService: LeadsService, leadImportService: LeadImportService, leadMergesService: LeadMergesService, leadAssignmentService: LeadAssignmentService) =>
  createTRPCRouter({
    list: crmProcedure.query(({ ctx }) => leadsService.list(ctx.tenant?.id ?? null)),
    filter: crmProcedure
      .input(FilterLeadsSchema)
      .query(({ input, ctx }) => leadsService.filter(input, ctx.tenant?.id ?? null)),
    get: crmProcedure
      .input(LeadIdSchema)
      .query(({ input, ctx }) => leadsService.get(input, ctx.tenant?.id ?? null)),
    getById: crmProcedure
      .input(LeadIdSchema)
      .query(({ input, ctx }) => leadsService.get(input, ctx.tenant?.id ?? null)),
    create: crmProtectedProcedure
      .input(CreateLeadSchema.omit({ tenantId: true }))
      .mutation(({ input, ctx }) => leadsService.create(input, ctx.tenant?.id ?? null, ctx.user?.id)),
    update: crmProtectedProcedure
      .input(UpdateLeadParamsSchema)
      .mutation(({ input, ctx }) => leadsService.update(input, ctx.tenant?.id ?? null, ctx.user?.id)),
    remove: crmProtectedProcedure
      .input(LeadIdSchema)
      .mutation(({ input, ctx }) => leadsService.remove(input, ctx.tenant?.id ?? null, ctx.user?.id)),
    bulkUpdate: crmProtectedProcedure
      .input(BulkUpdateLeadsSchema)
      .mutation(({ input, ctx }) => leadsService.bulkUpdate(input, ctx.tenant?.id ?? null, ctx.user?.id)),
    
    calculateScore: crmProtectedProcedure
      .input(LeadIdSchema)
      .query(({ input, ctx }) => leadsService.calculateScore(input.id, ctx.tenant?.id ?? null)),
    updateScore: crmProtectedProcedure
      .input(LeadIdSchema)
      .mutation(({ input, ctx }) => leadsService.updateScore(input.id, ctx.tenant?.id ?? null)),
    updateAllScores: crmProtectedProcedure
      .mutation(({ ctx }) => {
        if (!ctx.tenant?.id) throw new Error('Tenant ID required');
        return leadsService.updateAllScores(ctx.tenant.id);
      }),
    importFromCsv: crmProtectedProcedure
      .input(LeadImportRequestSchema)
      .mutation(({ input }) => leadImportService.requestImport(input)),
    confirmImport: crmProtectedProcedure
      .input(ConfirmLeadImportSchema)
      .mutation(({ input, ctx }) => {
        if (!ctx.tenant?.id || !ctx.user?.id) throw new Error('Authenticated tenant and user are required');
        if (ctx.user.role === 'VIEWER') throw new TRPCError({ code: 'FORBIDDEN', message: 'Seu perfil não tem permissão para confirmar importações.' });
        return leadImportService.confirmImport(input, ctx.tenant.id, ctx.user.id);
      }),
    merge: crmProtectedProcedure
      .input(MergeLeadsSchema)
      .mutation(({ input, ctx }) => {
        if (!ctx.tenant?.id || !ctx.user?.id) throw new Error('Authenticated tenant and user are required');
        if (ctx.user.role === 'VIEWER') throw new TRPCError({ code: 'FORBIDDEN', message: 'Seu perfil não tem permissão para mesclar leads.' });
        return leadMergesService.merge({ ...input, tenantId: ctx.tenant.id, actorId: ctx.user.id });
      }),
    assignmentPolicy: crmProtectedProcedure.query(({ ctx }) => {
      if (!ctx.tenant?.id) throw new TRPCError({ code: 'FORBIDDEN', message: 'Tenant obrigatório.' });
      return leadAssignmentService.getPolicy(ctx.tenant.id);
    }),
    saveAssignmentPolicy: crmProtectedProcedure
      .input(LeadAssignmentPolicyInputSchema)
      .mutation(({ input, ctx }) => {
        if (!ctx.tenant?.id || !ctx.user?.id) throw new TRPCError({ code: 'FORBIDDEN', message: 'Tenant e usuário obrigatórios.' });
        if (!['ROOT', 'ADMIN', 'MANAGER'].includes(ctx.user.role)) throw new TRPCError({ code: 'FORBIDDEN', message: 'Somente administradores e gerentes podem alterar o rodízio.' });
        return leadAssignmentService.savePolicy(ctx.tenant.id, input);
      }),
    
    convertToDeal: crmProtectedProcedure
      .input(ConvertLeadToDealSchema)
      .mutation(({ input, ctx }) => 
        leadsService.convertToDeal(
          input.leadId,
          {
            title: input.title,
            value: input.value,
            pipelineStageId: input.pipelineStageId,
            expectedCloseAt: input.expectedCloseAt,
            currencyCode: input.currencyCode,
            forecastCategory: input.forecastCategory,
          },
          ctx.tenant?.id ?? null,
          ctx.user?.id
        )
      ),
  });

export type LeadsRouter = ReturnType<typeof createLeadsRouter>;
