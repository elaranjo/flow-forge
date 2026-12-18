import { createTRPCRouter, protectedProcedure, tenantGuard } from '../../trpc/trpc';
import { z } from 'zod';
import {
  CreateUserSchema,
  UpdateUserParamsSchema,
  UserIdSchema,
} from './users.dto';
import type {
  CreateUserInput,
  UpdateUserParamsInput,
  UserIdInput,
} from './users.dto';
import {
  CreateCustomRoleInputSchema,
  UpdateCustomRoleInputSchema,
  DeleteCustomRoleInputSchema,
  CreatePermissionInputSchema,
  UpdatePermissionInputSchema,
  DeletePermissionInputSchema,
  AssignRoleToUserInputSchema,
  RemoveRoleFromUserInputSchema,
} from './users-router.types';
import type { UsersService } from './users.service';

export const createUsersRouter = (usersService: UsersService) =>
  createTRPCRouter({
    // Original user endpoints
    list: protectedProcedure.use(tenantGuard).query(({ ctx }) => usersService.list(ctx.tenant.id)),
    get: protectedProcedure.use(tenantGuard)
      .input(UserIdSchema)
      .query(({ input, ctx }) => usersService.get(input, ctx.tenant.id)),
    create: protectedProcedure
      .input(CreateUserSchema)
      .mutation(({ input }: { input: CreateUserInput }) => usersService.create(input)),
    update: protectedProcedure
      .input(UpdateUserParamsSchema)
      .mutation(({ input }: { input: UpdateUserParamsInput }) => usersService.update(input)),
    remove: protectedProcedure
      .input(UserIdSchema)
      .mutation(({ input }: { input: UserIdInput }) => usersService.remove(input)),

    // Users with roles
    listWithRoles: protectedProcedure.query(({ ctx }) => {
      if (!ctx.tenant) throw new Error('Tenant not found');
      return usersService.listUsersWithRoles(ctx.tenant.id);
    }),
    getWithRoles: protectedProcedure
      .input(z.object({ userId: z.string() }))
      .query(({ input }) => usersService.getUserWithRoles(input.userId)),
    getAllRoles: protectedProcedure
      .input(z.object({ userId: z.string() }))
      .query(({ input }) => usersService.getUserAllRoles(input.userId)),

    // Custom Roles
    listCustomRoles: protectedProcedure.query(({ ctx }) => {
      if (!ctx.tenant) throw new Error('Tenant not found');
      return usersService.listCustomRoles(ctx.tenant.id);
    }),
    getCustomRole: protectedProcedure
      .input(z.object({ roleId: z.string() }))
      .query(({ input }) => usersService.getCustomRole(input.roleId)),
    createCustomRole: protectedProcedure
      .input(CreateCustomRoleInputSchema)
      .mutation(({ ctx, input }) => {
        if (!ctx.tenant) throw new Error('Tenant not found');
        return usersService.createCustomRole(ctx.tenant.id, input);
      }),
    updateCustomRole: protectedProcedure
      .input(UpdateCustomRoleInputSchema)
      .mutation(({ input }) => {
        const { roleId, ...data } = input;
        return usersService.updateCustomRole(roleId, data);
      }),
    deleteCustomRole: protectedProcedure
      .input(DeleteCustomRoleInputSchema)
      .mutation(({ input }) => usersService.deleteCustomRole(input.roleId)),

    // Permissions
    listPermissions: protectedProcedure.query(() => usersService.listPermissions()),
    getPermission: protectedProcedure
      .input(z.object({ permissionId: z.string() }))
      .query(({ input }) => usersService.getPermission(input.permissionId)),
    createPermission: protectedProcedure
      .input(CreatePermissionInputSchema)
      .mutation(({ input }) => usersService.createPermission(input)),
    updatePermission: protectedProcedure
      .input(UpdatePermissionInputSchema)
      .mutation(({ input }) => {
        const { permissionId, ...data } = input;
        return usersService.updatePermission(permissionId, data);
      }),
    deletePermission: protectedProcedure
      .input(DeletePermissionInputSchema)
      .mutation(({ input }) => usersService.deletePermission(input.permissionId)),

    // User-Role Assignment
    assignRoleToUser: protectedProcedure
      .input(AssignRoleToUserInputSchema)
      .mutation(({ input }) => usersService.assignRoleToUser(input.userId, input.roleId)),
    removeRoleFromUser: protectedProcedure
      .input(RemoveRoleFromUserInputSchema)
      .mutation(({ input }) => usersService.removeRoleFromUser(input.userId, input.roleId)),
    updateUserRoles: protectedProcedure
      .input(z.object({ userId: z.string(), roleIds: z.array(z.string()) }))
      .mutation(({ input, ctx }) => {
        if (!ctx.tenant) throw new Error('Tenant not found');
        return usersService.updateUserRoles(input.userId, input.roleIds);
      }),

    // User Invitation
    inviteUser: protectedProcedure
      .input(z.object({
        email: z.string().email(),
        firstName: z.string().optional(),
        lastName: z.string().optional(),
        roleIds: z.array(z.string()).optional(),
      }))
      .mutation(({ ctx, input }) => {
        if (!ctx.tenant) throw new Error('Tenant not found');
        return usersService.inviteUser(
          ctx.tenant.id, 
          input.email, 
          input.roleIds,
          input.firstName,
          input.lastName
        );
      }),
  });
