import { z } from 'zod';

// User schemas
export const UserOutputSchema = z.object({
  id: z.string(),
  clerkId: z.string().optional(),
  email: z.string(),
  name: z.string().nullable(),
  role: z.enum(['ROOT', 'ADMIN', 'MANAGER', 'MEMBER', 'VIEWER']),
  tenantId: z.string(),
  createdAt: z.date(),
  updatedAt: z.date(),
  customRoles: z.array(z.object({
    id: z.string(),
    roleId: z.string(),
    role: z.object({
      id: z.string(),
      name: z.string(),
      description: z.string().nullable(),
    }),
  })).optional(),
});

export const UpdateUserInputSchema = z.object({
  userId: z.string(),
  name: z.string().optional(),
  role: z.enum(['ROOT', 'ADMIN', 'MANAGER', 'MEMBER', 'VIEWER']).optional(),
});

// Custom Role schemas
export const CustomRoleOutputSchema = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string().nullable(),
  tenantId: z.string(),
  createdAt: z.date(),
  updatedAt: z.date(),
  _count: z.object({
    users: z.number(),
    permissions: z.number(),
  }).optional(),
  permissions: z.array(z.object({
    id: z.string(),
    permissionId: z.string(),
    permission: z.object({
      id: z.string(),
      name: z.string(),
      description: z.string().nullable(),
      category: z.string(),
    }),
  })).optional(),
});

export const CreateCustomRoleInputSchema = z.object({
  name: z.string().min(1),
  description: z.string().optional(),
  permissionIds: z.array(z.string()).optional(),
});

export const UpdateCustomRoleInputSchema = z.object({
  roleId: z.string(),
  name: z.string().min(1).optional(),
  description: z.string().optional(),
  permissionIds: z.array(z.string()).optional(),
});

export const DeleteCustomRoleInputSchema = z.object({
  roleId: z.string(),
});

// Permission schemas
export const PermissionOutputSchema = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string().nullable(),
  category: z.string(),
  createdAt: z.date(),
});

export const CreatePermissionInputSchema = z.object({
  name: z.string().min(1),
  description: z.string().optional(),
  category: z.string().min(1),
});

export const UpdatePermissionInputSchema = z.object({
  permissionId: z.string(),
  name: z.string().min(1).optional(),
  description: z.string().optional(),
  category: z.string().min(1).optional(),
});

export const DeletePermissionInputSchema = z.object({
  permissionId: z.string(),
});

// User-Role assignment schemas
export const AssignRoleToUserInputSchema = z.object({
  userId: z.string(),
  roleId: z.string(),
});

export const RemoveRoleFromUserInputSchema = z.object({
  userId: z.string(),
  roleId: z.string(),
});

export type UserOutput = z.infer<typeof UserOutputSchema>;
export type UpdateUserInput = z.infer<typeof UpdateUserInputSchema>;
export type CustomRoleOutput = z.infer<typeof CustomRoleOutputSchema>;
export type CreateCustomRoleInput = z.infer<typeof CreateCustomRoleInputSchema>;
export type UpdateCustomRoleInput = z.infer<typeof UpdateCustomRoleInputSchema>;
export type DeleteCustomRoleInput = z.infer<typeof DeleteCustomRoleInputSchema>;
export type PermissionOutput = z.infer<typeof PermissionOutputSchema>;
export type CreatePermissionInput = z.infer<typeof CreatePermissionInputSchema>;
export type UpdatePermissionInput = z.infer<typeof UpdatePermissionInputSchema>;
export type DeletePermissionInput = z.infer<typeof DeletePermissionInputSchema>;
export type AssignRoleToUserInput = z.infer<typeof AssignRoleToUserInputSchema>;
export type RemoveRoleFromUserInput = z.infer<typeof RemoveRoleFromUserInputSchema>;
