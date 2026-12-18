import { Injectable } from '@nestjs/common';
import { createTRPCRouter, crmProtectedProcedure, crmProcedure } from '../../trpc/trpc';
import { z } from 'zod';
import { UserManagementService } from './user-management.service';
import {
  CreateUserProfileSchema,
  UpdateUserProfileSchema,
  CreateUserGroupSchema,
  UpdateUserGroupSchema,
  AddUserGroupMemberSchema,
  AssignDealToUserSchema,
} from './user-management.dto';

@Injectable()
export class UserManagementRouter {
  constructor(private userManagementService: UserManagementService) {}

  createRouter() {
    return createUserManagementRouter(this.userManagementService);
  }
}

export function createUserManagementRouter(
  userManagementService: UserManagementService,
) {
  return createTRPCRouter({
      // ============================================
      // User Profiles
      // ============================================
      listProfiles: crmProcedure.query(({ ctx }) =>
        userManagementService.listProfiles(ctx.tenant?.id ?? ''),
      ),

      createProfile: crmProtectedProcedure
        .input(CreateUserProfileSchema)
        .mutation(({ input, ctx }) =>
          userManagementService.createProfile(input, ctx.tenant?.id ?? ''),
        ),

      updateProfile: crmProtectedProcedure
        .input(
          z.object({
            profileId: z.string(),
            data: UpdateUserProfileSchema,
          }),
        )
        .mutation(({ input }) =>
          userManagementService.updateProfile(input.profileId, input.data),
        ),

      deleteProfile: crmProtectedProcedure
        .input(z.object({ profileId: z.string() }))
        .mutation(({ input }) =>
          userManagementService.deleteProfile(input.profileId),
        ),

      // ============================================
      // User Groups
      // ============================================
      listGroups: crmProcedure.query(({ ctx }) =>
        userManagementService.listGroups(ctx.tenant?.id ?? ''),
      ),

      getGroup: crmProcedure
        .input(z.object({ groupId: z.string() }))
        .query(({ input }) =>
          userManagementService.getGroup(input.groupId),
        ),

      createGroup: crmProtectedProcedure
        .input(CreateUserGroupSchema)
        .mutation(({ input, ctx }) =>
          userManagementService.createGroup(input, ctx.tenant?.id ?? ''),
        ),

      updateGroup: crmProtectedProcedure
        .input(
          z.object({
            groupId: z.string(),
            data: UpdateUserGroupSchema,
          }),
        )
        .mutation(({ input }) =>
          userManagementService.updateGroup(input.groupId, input.data),
        ),

      deleteGroup: crmProtectedProcedure
        .input(z.object({ groupId: z.string() }))
        .mutation(({ input }) =>
          userManagementService.deleteGroup(input.groupId),
        ),

      // ============================================
      // Group Members
      // ============================================
      listGroupMembers: crmProcedure
        .input(z.object({ groupId: z.string() }))
        .query(({ input }) =>
          userManagementService.listGroupMembers(input.groupId),
        ),

      addGroupMember: crmProtectedProcedure
        .input(
          z.object({
            groupId: z.string(),
            userId: z.string(),
          }),
        )
        .mutation(({ input }) =>
          userManagementService.addGroupMember(input.groupId, {
            userId: input.userId,
          }),
        ),

      removeGroupMember: crmProtectedProcedure
        .input(
          z.object({
            groupId: z.string(),
            userId: z.string(),
          }),
        )
        .mutation(({ input }) =>
          userManagementService.removeGroupMember(
            input.groupId,
            input.userId,
          ),
        ),

      // ============================================
      // Stage Profiles
      // ============================================
      listStageProfiles: crmProcedure
        .input(z.object({ stageId: z.string() }))
        .query(({ input }) =>
          userManagementService.listStageProfiles(input.stageId),
        ),

      addProfileToStage: crmProtectedProcedure
        .input(
          z.object({
            stageId: z.string(),
            profileId: z.string(),
          }),
        )
        .mutation(({ input }) =>
          userManagementService.addProfileToStage(
            input.stageId,
            input.profileId,
          ),
        ),

      removeProfileFromStage: crmProtectedProcedure
        .input(
          z.object({
            stageId: z.string(),
            profileId: z.string(),
          }),
        )
        .mutation(({ input }) =>
          userManagementService.removeProfileFromStage(
            input.stageId,
            input.profileId,
          ),
        ),

      getGroupsForStage: crmProcedure
        .input(z.object({ stageId: z.string() }))
        .query(({ input }) =>
          userManagementService.getGroupsForStage(input.stageId),
        ),

      // ============================================
      // Deal Assignment
      // ============================================
      getDealAssignment: crmProcedure
        .input(z.object({ dealId: z.string() }))
        .query(({ input }) =>
          userManagementService.getDealAssignment(input.dealId),
        ),

      assignDealToUser: crmProtectedProcedure
        .input(
          z.object({
            dealId: z.string(),
            userId: z.string(),
          }),
        )
        .mutation(({ input }) =>
          userManagementService.assignDealToUser(
            input.dealId,
            input.userId,
          ),
        ),

      // ============================================
      // Stage Movement History
      // ============================================
      getDealMovementHistory: crmProcedure
        .input(z.object({ dealId: z.string() }))
        .query(({ input }) =>
          userManagementService.getDealMovementHistory(input.dealId),
        ),

      getStageMovementHistory: crmProcedure
        .input(
          z.object({
            stageId: z.string(),
            limit: z.number().optional(),
          }),
        )
        .query(({ input }) =>
          userManagementService.getStageMovementHistory(
            input.stageId,
            input.limit,
          ),
        ),
  });
}
