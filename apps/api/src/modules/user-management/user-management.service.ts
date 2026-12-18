import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import {
  CreateUserProfile,
  CreateUserGroup,
  UpdateUserGroup,
  AddUserGroupMember,
  AssignDealToUser,
} from './user-management.dto';

@Injectable()
export class UserManagementService {
  constructor(private prisma: PrismaService) {}

  // ============================================
  // User Profiles
  // ============================================

  async listProfiles(tenantId: string) {
    return this.prisma.userProfile.findMany({
      where: { tenantId },
      orderBy: { createdAt: 'asc' },
    });
  }

  async createProfile(input: CreateUserProfile, tenantId: string) {
    return this.prisma.userProfile.create({
      data: {
        name: input.name,
        tenantId,
      },
    });
  }

  async updateProfile(profileId: string, input: { name: string }) {
    return this.prisma.userProfile.update({
      where: { id: profileId },
      data: { name: input.name },
    });
  }

  async deleteProfile(profileId: string) {
    return this.prisma.userProfile.delete({
      where: { id: profileId },
    });
  }

  // ============================================
  // User Groups
  // ============================================

  async listGroups(tenantId: string) {
    return this.prisma.userGroup.findMany({
      where: { tenantId },
      include: {
        roles: {
          include: { role: true },
        },
        members: {
          include: { user: true },
        },
      },
      orderBy: { createdAt: 'asc' },
    });
  }

  async getGroup(groupId: string) {
    return this.prisma.userGroup.findUnique({
      where: { id: groupId },
      include: {
        roles: {
          include: { role: true },
        },
        members: {
          include: { user: true },
        },
      },
    });
  }

  async createGroup(input: CreateUserGroup, tenantId: string) {
    return this.prisma.userGroup.create({
      data: {
        name: input.name,
        tenantId,
        roles: input.roleIds
          ? {
              createMany: {
                data: input.roleIds.map((roleId) => ({
                  roleId,
                })),
              },
            }
          : undefined,
      },
      include: {
        roles: {
          include: { role: true },
        },
      },
    });
  }

  async updateGroup(groupId: string, input: UpdateUserGroup) {
    return this.prisma.userGroup.update({
      where: { id: groupId },
      data: {
        name: input.name,
        roles: input.roleIds
          ? {
              deleteMany: {},
              createMany: {
                data: input.roleIds.map((roleId) => ({
                  roleId,
                })),
              },
            }
          : undefined,
      },
      include: {
        roles: {
          include: { role: true },
        },
      },
    });
  }

  async deleteGroup(groupId: string) {
    return this.prisma.userGroup.delete({
      where: { id: groupId },
    });
  }

  // ============================================
  // Group Members
  // ============================================

  async addGroupMember(groupId: string, input: AddUserGroupMember) {
    return this.prisma.userGroupMember.create({
      data: {
        groupId,
        userId: input.userId,
      },
      include: { user: true },
    });
  }

  async removeGroupMember(groupId: string, userId: string) {
    return this.prisma.userGroupMember.delete({
      where: {
        groupId_userId: {
          groupId,
          userId,
        },
      },
    });
  }

  async listGroupMembers(groupId: string) {
    return this.prisma.userGroupMember.findMany({
      where: { groupId },
      include: { user: true },
      orderBy: { createdAt: 'asc' },
    });
  }

  // ============================================
  // Stage Profiles
  // ============================================

  async addProfileToStage(stageId: string, profileId: string) {
    return this.prisma.stageUserProfile.create({
      data: {
        stageId,
        profileId,
      },
      include: { profile: true },
    });
  }

  async removeProfileFromStage(stageId: string, profileId: string) {
    return this.prisma.stageUserProfile.delete({
      where: {
        stageId_profileId: {
          stageId,
          profileId,
        },
      },
    });
  }

  async listStageProfiles(stageId: string) {
    return this.prisma.stageUserProfile.findMany({
      where: { stageId },
      include: { profile: true },
      orderBy: { createdAt: 'asc' },
    });
  }

  async getGroupsForStage(stageId: string) {
    const stageProfiles = await this.prisma.stageUserProfile.findMany({
      where: { stageId },
      include: {
        profile: {
          include: {
            userGroupProfiles: {
              include: { group: true },
            },
          },
        },
      },
    });

    const groups = new Map();
    stageProfiles.forEach((sp) => {
      sp.profile.userGroupProfiles.forEach((ugp) => {
        groups.set(ugp.group.id, ugp.group);
      });
    });

    return Array.from(groups.values());
  }

  // ============================================
  // Deal Assignment
  // ============================================

  async assignDealToGroup(dealId: string, groupId: string) {
    return this.prisma.dealAssignment.upsert({
      where: { dealId },
      update: { groupId },
      create: { dealId, groupId },
      include: {
        group: {
          include: { members: { include: { user: true } } },
        },
      },
    });
  }

  async assignDealToUser(dealId: string, userId: string) {
    const assignment = await this.prisma.dealAssignment.findUnique({
      where: { dealId },
    });

    if (!assignment) {
      throw new Error('Deal assignment not found');
    }

    return this.prisma.dealAssignment.update({
      where: { dealId },
      data: { assignedUserId: userId },
      include: {
        assignedUser: true,
        group: true,
      },
    });
  }

  async getDealAssignment(dealId: string) {
    return this.prisma.dealAssignment.findUnique({
      where: { dealId },
      include: {
        group: {
          include: { members: { include: { user: true } } },
        },
        assignedUser: true,
      },
    });
  }

  // ============================================
  // Stage Movement History
  // ============================================

  async recordStageMovement(
    dealId: string,
    toStageId: string,
    fromStageId?: string,
    movedByUserId?: string,
  ) {
    return this.prisma.stageMovementHistory.create({
      data: {
        dealId,
        toStageId,
        fromStageId,
        movedByUserId,
      },
      include: {
        fromStage: true,
        toStage: true,
        movedByUser: true,
      },
    });
  }

  async getDealMovementHistory(dealId: string) {
    return this.prisma.stageMovementHistory.findMany({
      where: { dealId },
      include: {
        fromStage: true,
        toStage: true,
        movedByUser: true,
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async getStageMovementHistory(stageId: string, limit = 50) {
    return this.prisma.stageMovementHistory.findMany({
      where: {
        OR: [{ toStageId: stageId }, { fromStageId: stageId }],
      },
      include: {
        deal: true,
        fromStage: true,
        toStage: true,
        movedByUser: true,
      },
      orderBy: { createdAt: 'desc' },
      take: limit,
    });
  }
}
