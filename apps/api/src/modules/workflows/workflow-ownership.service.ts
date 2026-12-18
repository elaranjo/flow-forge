import { Injectable, Logger, ForbiddenException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { WorkflowSharePermission } from '@prisma/client';

export interface ShareWorkflowInput {
  workflowId: string;
  tenantId: string;
  sharedBy: string;
  userId?: string;
  userGroupId?: string;
  permission: WorkflowSharePermission;
}

export interface CheckWorkflowPermissionInput {
  workflowId: string;
  userId: string;
  tenantId: string;
  permission: WorkflowSharePermission;
}

@Injectable()
export class WorkflowOwnershipService {
  private readonly logger = new Logger(WorkflowOwnershipService.name);

  constructor(private prisma: PrismaService) {}

  /**
   * Cria ownership de um workflow (chamado automaticamente ao criar workflow)
   */
  async createOwnership(workflowId: string, ownerId: string, tenantId: string) {
    const existing = await this.prisma.workflowOwnership.findUnique({
      where: { workflowId },
    });

    if (existing) {
      this.logger.warn(`Ownership already exists for workflow ${workflowId}`);
      return existing;
    }

    return this.prisma.workflowOwnership.create({
      data: {
        workflowId,
        ownerId,
        tenantId,
      },
      include: {
        owner: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
      },
    });
  }

  /**
   * Obtém o owner de um workflow
   */
  async getOwnership(workflowId: string) {
    return this.prisma.workflowOwnership.findUnique({
      where: { workflowId },
      include: {
        owner: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
      },
    });
  }

  /**
   * Transfere ownership de um workflow
   */
  async transferOwnership(workflowId: string, newOwnerId: string, currentUserId: string) {
    const ownership = await this.getOwnership(workflowId);

    if (!ownership) {
      throw new NotFoundException('Workflow ownership not found');
    }

    if (ownership.ownerId !== currentUserId) {
      throw new ForbiddenException('Only the owner can transfer ownership');
    }

    return this.prisma.workflowOwnership.update({
      where: { workflowId },
      data: { ownerId: newOwnerId },
      include: {
        owner: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
      },
    });
  }

  /**
   * Compartilha um workflow com usuário ou grupo
   */
  async shareWorkflow(input: ShareWorkflowInput) {
    if (!input.userId && !input.userGroupId) {
      throw new Error('Either userId or userGroupId must be provided');
    }

    // Verifica se o usuário que está compartilhando tem permissão MANAGE
    const canShare = await this.hasPermission({
      workflowId: input.workflowId,
      userId: input.sharedBy,
      tenantId: input.tenantId,
      permission: 'MANAGE',
    });

    if (!canShare) {
      throw new ForbiddenException('You do not have permission to share this workflow');
    }

    // Cria ou atualiza o compartilhamento
    const existingShare = await this.prisma.workflowShare.findFirst({
      where: {
        workflowId: input.workflowId,
        ...(input.userId ? { userId: input.userId } : { userGroupId: input.userGroupId }),
        permission: input.permission,
      },
    });

    if (existingShare) {
      return existingShare;
    }

    return this.prisma.workflowShare.create({
      data: {
        workflowId: input.workflowId,
        userId: input.userId,
        userGroupId: input.userGroupId,
        permission: input.permission,
        tenantId: input.tenantId,
        sharedBy: input.sharedBy,
      },
      include: {
        user: input.userId
          ? {
              select: {
                id: true,
                name: true,
                email: true,
              },
            }
          : undefined,
        userGroup: input.userGroupId
          ? {
              select: {
                id: true,
                name: true,
              },
            }
          : undefined,
      },
    });
  }

  /**
   * Remove compartilhamento de um workflow
   */
  async unshareWorkflow(shareId: string, userId: string, tenantId: string) {
    const share = await this.prisma.workflowShare.findUnique({
      where: { id: shareId },
      include: { workflow: true },
    });

    if (!share) {
      throw new NotFoundException('Share not found');
    }

    // Verifica se o usuário tem permissão MANAGE no workflow
    const canUnshare = await this.hasPermission({
      workflowId: share.workflowId,
      userId,
      tenantId,
      permission: 'MANAGE',
    });

    if (!canUnshare) {
      throw new ForbiddenException('You do not have permission to unshare this workflow');
    }

    await this.prisma.workflowShare.delete({
      where: { id: shareId },
    });

    this.logger.log(`Workflow ${share.workflowId} unshared (share ID: ${shareId})`);
  }

  /**
   * Lista todos os compartilhamentos de um workflow
   */
  async listWorkflowShares(workflowId: string, tenantId: string) {
    return this.prisma.workflowShare.findMany({
      where: {
        workflowId,
        tenantId,
      },
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
        userGroup: {
          select: {
            id: true,
            name: true,
          },
        },
        sharedByUser: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  /**
   * Lista workflows compartilhados com um usuário
   */
  async listSharedWithUser(userId: string, tenantId: string) {
    // Busca grupos do usuário
    const userGroups = await this.prisma.userGroupMember.findMany({
      where: { userId },
      select: { groupId: true },
    });

    const groupIds = userGroups.map((ug) => ug.groupId);

    return this.prisma.workflowShare.findMany({
      where: {
        tenantId,
        OR: [
          { userId },
          ...(groupIds.length > 0 ? [{ userGroupId: { in: groupIds } }] : []),
        ],
      },
      include: {
        workflow: {
          select: {
            id: true,
            name: true,
            description: true,
            status: true,
            createdAt: true,
          },
        },
        sharedByUser: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  /**
   * Verifica se um usuário tem permissão em um workflow
   */
  async hasPermission(input: CheckWorkflowPermissionInput): Promise<boolean> {
    // 1. Verifica se é o owner
    const ownership = await this.prisma.workflowOwnership.findUnique({
      where: { workflowId: input.workflowId },
    });

    if (ownership?.ownerId === input.userId) {
      return true; // Owner tem todas as permissões
    }

    // 2. Busca grupos do usuário
    const userGroups = await this.prisma.userGroupMember.findMany({
      where: { userId: input.userId },
      select: { groupId: true },
    });

    const groupIds = userGroups.map((ug) => ug.groupId);

    // 3. Verifica compartilhamentos diretos ou via grupo
    const shares = await this.prisma.workflowShare.findMany({
      where: {
        workflowId: input.workflowId,
        tenantId: input.tenantId,
        OR: [
          { userId: input.userId },
          ...(groupIds.length > 0 ? [{ userGroupId: { in: groupIds } }] : []),
        ],
      },
    });

    if (shares.length === 0) {
      return false;
    }

    // 4. Verifica hierarquia de permissões
    const permissionHierarchy: Record<WorkflowSharePermission, number> = {
      VIEW: 1,
      EXECUTE: 2,
      EDIT: 3,
      MANAGE: 4,
    };

    const requiredLevel = permissionHierarchy[input.permission];
    const userMaxLevel = Math.max(...shares.map((s) => permissionHierarchy[s.permission]));

    return userMaxLevel >= requiredLevel;
  }

  /**
   * Lista workflows acessíveis por um usuário (owned + shared)
   */
  async listAccessibleWorkflows(userId: string, tenantId: string) {
    // 1. Workflows que o usuário é owner
    const ownedWorkflows = await this.prisma.workflow.findMany({
      where: {
        tenantId,
        ownership: {
          ownerId: userId,
        },
      },
      include: {
        ownership: {
          select: {
            owner: {
              select: {
                id: true,
                name: true,
                email: true,
              },
            },
          },
        },
      },
    });

    // 2. Workflows compartilhados com o usuário
    const sharedWithUser = await this.listSharedWithUser(userId, tenantId);
    const sharedWorkflowIds = sharedWithUser.map((s) => s.workflowId);

    const sharedWorkflows = await this.prisma.workflow.findMany({
      where: {
        id: { in: sharedWorkflowIds },
        tenantId,
      },
      include: {
        ownership: {
          select: {
            owner: {
              select: {
                id: true,
                name: true,
                email: true,
              },
            },
          },
        },
      },
    });

    return {
      owned: ownedWorkflows,
      shared: sharedWorkflows,
      all: [...ownedWorkflows, ...sharedWorkflows],
    };
  }
}
