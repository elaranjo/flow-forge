import { z } from 'zod';
// Enum local alinhado ao schema Prisma (UserRole: ADMIN, MANAGER, MEMBER, VIEWER)
export const UserRoles = z.enum(['ROOT', 'ADMIN', 'MANAGER', 'MEMBER', 'VIEWER']);

export const UserSchema = z.object({
  id: z.string(),
  email: z.string().email(),
  name: z.string().min(1).nullable().optional(),
  role: UserRoles,
  createdAt: z.date(),
  updatedAt: z.date(),
});

export type User = z.infer<typeof UserSchema>;

export const CreateUserSchema = z.object({
  email: z.string().email(),
  name: z.string().min(1).optional(),
  role: UserRoles.optional(),
});

export type CreateUserInput = z.infer<typeof CreateUserSchema>;

export const UpdateUserSchema = CreateUserSchema.partial().extend({
  password: z.string().optional(),
  image: z.string().optional(),
  language: z.string().optional(),
});

export type UpdateUserInput = z.infer<typeof UpdateUserSchema>;

export const UserIdSchema = z.object({
  id: z.string(),
});

export type UserIdInput = z.infer<typeof UserIdSchema>;

export const UpdateUserParamsSchema = z.object({
  id: z.string(),
  data: UpdateUserSchema,
});

export type UpdateUserParamsInput = z.infer<typeof UpdateUserParamsSchema>;
