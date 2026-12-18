import { z } from 'zod';

export const UserProfileSchema = z.object({
  id: z.string(),
  name: z.string(),
  tenantId: z.string(),
  createdAt: z.date(),
  updatedAt: z.date(),
});

export const CreateUserProfileSchema = z.object({
  name: z.string().min(1, 'Profile name is required'),
});

export const UpdateUserProfileSchema = z.object({
  name: z.string().min(1, 'Profile name is required'),
});

export const UserGroupSchema = z.object({
  id: z.string(),
  name: z.string(),
  tenantId: z.string(),
  createdAt: z.date(),
  updatedAt: z.date(),
});

export const CreateUserGroupSchema = z.object({
  name: z.string().min(1, 'Group name is required'),
  roleIds: z.array(z.string()).optional(),
});

export const UpdateUserGroupSchema = z.object({
  name: z.string().min(1, 'Group name is required').optional(),
  roleIds: z.array(z.string()).optional(),
});

export const UserGroupMemberSchema = z.object({
  id: z.string(),
  groupId: z.string(),
  userId: z.string(),
  createdAt: z.date(),
});

export const AddUserGroupMemberSchema = z.object({
  userId: z.string().min(1, 'User ID is required'),
});

export const StageMovementHistorySchema = z.object({
  id: z.string(),
  dealId: z.string(),
  fromStageId: z.string().nullable(),
  toStageId: z.string(),
  movedByUserId: z.string().nullable(),
  createdAt: z.date(),
});

export const DealAssignmentSchema = z.object({
  id: z.string(),
  dealId: z.string(),
  groupId: z.string(),
  assignedUserId: z.string().nullable(),
  createdAt: z.date(),
  updatedAt: z.date(),
});

export const AssignDealToUserSchema = z.object({
  userId: z.string().min(1, 'User ID is required'),
});

export type UserProfile = z.infer<typeof UserProfileSchema>;
export type CreateUserProfile = z.infer<typeof CreateUserProfileSchema>;
export type UpdateUserProfile = z.infer<typeof UpdateUserProfileSchema>;
export type UserGroup = z.infer<typeof UserGroupSchema>;
export type CreateUserGroup = z.infer<typeof CreateUserGroupSchema>;
export type UpdateUserGroup = z.infer<typeof UpdateUserGroupSchema>;
export type UserGroupMember = z.infer<typeof UserGroupMemberSchema>;
export type AddUserGroupMember = z.infer<typeof AddUserGroupMemberSchema>;
export type StageMovementHistory = z.infer<typeof StageMovementHistorySchema>;
export type DealAssignment = z.infer<typeof DealAssignmentSchema>;
export type AssignDealToUser = z.infer<typeof AssignDealToUserSchema>;
