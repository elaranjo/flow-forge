import { z } from 'zod';
import { crmProtectedProcedure, createTRPCRouter } from '../../trpc/trpc';
import { WorkflowOwnershipService } from './workflow-ownership.service';

const WorkflowSharePermissionSchema = z.enum(['VIEW', 'EDIT', 'EXECUTE', 'MANAGE']);

const shareWorkflowSchema = z.object({
  workflowId: z.string(),
  userId: z.string().optional(),
  userGroupId: z.string().optional(),
  permission: WorkflowSharePermissionSchema,
});

const unshareWorkflowSchema = z.object({
  shareId: z.string(),
});

const transferOwnershipSchema = z.object({
  workflowId: z.string(),
  newOwnerId: z.string(),
});

const checkPermissionSchema = z.object({
  workflowId: z.string(),
  permission: WorkflowSharePermissionSchema,
});

const listWorkflowSharesSchema = z.object({
  workflowId: z.string(),
});

export function createWorkflowOwnershipRouter(
  workflowOwnershipService: WorkflowOwnershipService,
) {
  return createTRPCRouter({
    // Compartilhar workflow
    shareWorkflow: crmProtectedProcedure
      .input(shareWorkflowSchema)
      .mutation(async ({ input, ctx }) => {
        return workflowOwnershipService.shareWorkflow({
          workflowId: input.workflowId,
          userId: input.userId,
          userGroupId: input.userGroupId,
          permission: input.permission as any,
          tenantId: ctx.tenant.id,
          sharedBy: ctx.user.id,
        });
      }),

    // Remover compartilhamento
    unshareWorkflow: crmProtectedProcedure
      .input(unshareWorkflowSchema)
      .mutation(async ({ input, ctx }) => {
        await workflowOwnershipService.unshareWorkflow(
          input.shareId,
          ctx.user.id,
          ctx.tenant.id,
        );
        return { success: true };
      }),

    // Transferir ownership
    transferOwnership: crmProtectedProcedure
      .input(transferOwnershipSchema)
      .mutation(async ({ input, ctx }) => {
        return workflowOwnershipService.transferOwnership(
          input.workflowId,
          input.newOwnerId,
          ctx.user.id,
        );
      }),

    // Listar compartilhamentos de um workflow
    listWorkflowShares: crmProtectedProcedure
      .input(listWorkflowSharesSchema)
      .query(async ({ input, ctx }) => {
        return workflowOwnershipService.listWorkflowShares(
          input.workflowId,
          ctx.tenant.id,
        );
      }),

    // Listar workflows compartilhados com o usuário
    listSharedWithMe: crmProtectedProcedure.query(async ({ ctx }) => {
      return workflowOwnershipService.listSharedWithUser(
        ctx.user.id,
        ctx.tenant.id,
      );
    }),

    // Listar workflows acessíveis (owned + shared)
    listAccessibleWorkflows: crmProtectedProcedure.query(async ({ ctx }) => {
      return workflowOwnershipService.listAccessibleWorkflows(
        ctx.user.id,
        ctx.tenant.id,
      );
    }),

    // Verificar permissão
    checkPermission: crmProtectedProcedure
      .input(checkPermissionSchema)
      .query(async ({ input, ctx }) => {
        const hasPermission = await workflowOwnershipService.hasPermission({
          workflowId: input.workflowId,
          userId: ctx.user.id,
          tenantId: ctx.tenant.id,
          permission: input.permission as any,
        });
        return { hasPermission };
      }),

    // Obter ownership de um workflow
    getOwnership: crmProtectedProcedure
      .input(z.object({ workflowId: z.string() }))
      .query(async ({ input }) => {
        return workflowOwnershipService.getOwnership(input.workflowId);
      }),
  });
}
