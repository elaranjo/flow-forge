import { z } from 'zod';
import { crmProtectedProcedure, createTRPCRouter } from '../../trpc/trpc';
import { RbacService } from './rbac.service';
import { Injectable } from '@nestjs/common';

const grantPermissionSchema = z.object({
  resourceType: z.enum(['PIPELINE', 'WORKFLOW', 'DASHBOARD', 'REPORT']),
  resourceId: z.string(),
  userId: z.string().optional(),
  userGroupId: z.string().optional(),
  permission: z.enum(['VIEW', 'EDIT', 'DELETE', 'EXECUTE', 'MANAGE']),
});

const checkPermissionSchema = z.object({
  resourceType: z.enum(['PIPELINE', 'WORKFLOW', 'DASHBOARD', 'REPORT']),
  resourceId: z.string(),
  permission: z.enum(['VIEW', 'EDIT', 'DELETE', 'EXECUTE', 'MANAGE']),
});

const getResourcePermissionsSchema = z.object({
  resourceType: z.enum(['PIPELINE', 'WORKFLOW', 'DASHBOARD', 'REPORT']),
  resourceId: z.string(),
});

const listPermissionsSchema = z.object({
  resourceType: z.enum(['PIPELINE', 'WORKFLOW', 'DASHBOARD', 'REPORT']).optional(),
});

@Injectable()
export class RbacRouter {
  constructor(private rbacService: RbacService) {}

  rbacRouter = createRbacRouter(this.rbacService);
}

export function createRbacRouter(rbacService: RbacService) {
  return createTRPCRouter({
    listPermissions: crmProtectedProcedure
      .input(listPermissionsSchema)
      .query(async ({ input, ctx }) => {
        return rbacService.listPermissions(ctx.tenant.id, input.resourceType);
      }),

    grantPermission: crmProtectedProcedure
      .input(grantPermissionSchema)
      .mutation(async ({ input, ctx }) => {
        await rbacService.grantPermission({
          tenantId: ctx.tenant.id,
          ...input,
        });
        return { success: true };
      }),

    revokePermission: crmProtectedProcedure
      .input(grantPermissionSchema)
      .mutation(async ({ input, ctx }) => {
        await rbacService.revokePermission({
          tenantId: ctx.tenant.id,
          ...input,
        });
        return { success: true };
      }),

    checkPermission: crmProtectedProcedure
      .input(checkPermissionSchema)
      .query(async ({ input, ctx }) => {
        const hasPermission = await rbacService.hasPermission({
          tenantId: ctx.tenant.id,
          userId: ctx.user.id,
          ...input,
        });
        return { hasPermission };
      }),

    getResourcePermissions: crmProtectedProcedure
      .input(getResourcePermissionsSchema)
      .query(async ({ input, ctx }) => {
        return rbacService.getResourcePermissions(
          ctx.tenant.id,
          input.resourceType,
          input.resourceId
        );
      }),

    getUserPermissions: crmProtectedProcedure
      .query(async ({ ctx }) => {
        return rbacService.getUserPermissions(ctx.tenant.id, ctx.user.id);
      }),
  });
}
