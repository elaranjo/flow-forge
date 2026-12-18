import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';

export type ResourceType = 'PIPELINE' | 'WORKFLOW' | 'DASHBOARD' | 'REPORT';
export type ResourcePermission = 'VIEW' | 'EDIT' | 'DELETE' | 'EXECUTE' | 'MANAGE';

export interface GrantPermissionInput {
  tenantId: string;
  resourceType: ResourceType;
  resourceId: string;
  userId?: string;
  userGroupId?: string;
  permission: ResourcePermission;
}

export interface CheckPermissionInput {
  tenantId: string;
  userId: string;
  resourceType: ResourceType;
  resourceId: string;
  permission: ResourcePermission;
}

@Injectable()
export class RbacService {
  private readonly logger = new Logger(RbacService.name);

  constructor(private prisma: PrismaService) {}

  async grantPermission(input: GrantPermissionInput): Promise<void> {
    if (!input.userId && !input.userGroupId) {
      throw new Error('Either userId or userGroupId must be provided');
    }

    await this.prisma.$executeRaw`
      INSERT INTO "ResourcePermission" (
        id, "tenantId", "resourceType", "resourceId", 
        "userId", "userGroupId", permission, "createdAt", "updatedAt"
      ) VALUES (
        gen_random_uuid()::text,
        ${input.tenantId},
        ${input.resourceType},
        ${input.resourceId},
        ${input.userId || null},
        ${input.userGroupId || null},
        ${input.permission},
        NOW(),
        NOW()
      )
      ON CONFLICT ("tenantId", "resourceType", "resourceId", "userId", permission)
      DO NOTHING
    `;

    this.logger.log(
      `Granted ${input.permission} on ${input.resourceType}:${input.resourceId} to ${input.userId ? `user ${input.userId}` : `group ${input.userGroupId}`}`
    );
  }

  async revokePermission(input: GrantPermissionInput): Promise<void> {
    await this.prisma.$executeRaw`
      DELETE FROM "ResourcePermission"
      WHERE "tenantId" = ${input.tenantId}
        AND "resourceType" = ${input.resourceType}
        AND "resourceId" = ${input.resourceId}
        AND "permission" = ${input.permission}
        ${input.userId ? this.prisma.$queryRaw`AND "userId" = ${input.userId}` : this.prisma.$queryRaw``}
        ${input.userGroupId ? this.prisma.$queryRaw`AND "userGroupId" = ${input.userGroupId}` : this.prisma.$queryRaw``}
    `;

    this.logger.log(
      `Revoked ${input.permission} on ${input.resourceType}:${input.resourceId} from ${input.userId ? `user ${input.userId}` : `group ${input.userGroupId}`}`
    );
  }

  async hasPermission(input: CheckPermissionInput): Promise<boolean> {
    const userGroups = await this.prisma.$queryRaw<any[]>`
      SELECT "groupId" FROM "UserGroupMember"
      WHERE "userId" = ${input.userId}
    `;

    const groupIds = userGroups.map((ug) => ug.groupId);

    if (groupIds.length === 0) {
      const permissions = await this.prisma.$queryRaw<any[]>`
        SELECT * FROM "ResourcePermission"
        WHERE "tenantId" = ${input.tenantId}
          AND "resourceType" = ${input.resourceType}
          AND "resourceId" = ${input.resourceId}
          AND permission = ${input.permission}
          AND "userId" = ${input.userId}
      `;
      return permissions.length > 0;
    }

    const permissions = await this.prisma.$queryRaw<any[]>`
      SELECT * FROM "ResourcePermission"
      WHERE "tenantId" = ${input.tenantId}
        AND "resourceType" = ${input.resourceType}
        AND "resourceId" = ${input.resourceId}
        AND permission = ${input.permission}
        AND (
          "userId" = ${input.userId}
          OR "userGroupId" = ANY(ARRAY[${groupIds.join(',')}]::text[])
        )
    `;

    return permissions.length > 0;
  }

  async getResourcePermissions(tenantId: string, resourceType: ResourceType, resourceId: string) {
    const permissions = await this.prisma.$queryRaw<any[]>`
      SELECT 
        rp.*,
        u.name as "userName",
        ug.name as "groupName"
      FROM "ResourcePermission" rp
      LEFT JOIN "User" u ON rp."userId" = u.id
      LEFT JOIN "UserGroup" ug ON rp."userGroupId" = ug.id
      WHERE rp."tenantId" = ${tenantId}
        AND rp."resourceType" = ${resourceType}
        AND rp."resourceId" = ${resourceId}
      ORDER BY rp."createdAt" DESC
    `;

    return permissions;
  }

  async listPermissions(tenantId: string, resourceType?: ResourceType) {
    if (resourceType) {
      return this.prisma.$queryRaw<any[]>`
        SELECT 
          id,
          "resourceType",
          "resourceId",
          "userId",
          "userGroupId" as "groupId",
          permission,
          "createdAt"
        FROM "ResourcePermission"
        WHERE "tenantId" = ${tenantId}
          AND "resourceType" = ${resourceType}
        ORDER BY "createdAt" DESC
      `;
    }

    return this.prisma.$queryRaw<any[]>`
      SELECT 
        id,
        "resourceType",
        "resourceId",
        "userId",
        "userGroupId" as "groupId",
        permission,
        "createdAt"
      FROM "ResourcePermission"
      WHERE "tenantId" = ${tenantId}
      ORDER BY "createdAt" DESC
    `;
  }

  async getUserPermissions(tenantId: string, userId: string) {
    const userGroups = await this.prisma.$queryRaw<any[]>`
      SELECT "groupId" FROM "UserGroupMember"
      WHERE "userId" = ${userId}
    `;

    const groupIds = userGroups.map((ug) => ug.groupId);

    if (groupIds.length === 0) {
      const permissions = await this.prisma.$queryRaw<any[]>`
        SELECT 
          "resourceType",
          "resourceId",
          permission
        FROM "ResourcePermission"
        WHERE "tenantId" = ${tenantId}
          AND "userId" = ${userId}
      `;
      return permissions;
    }

    const permissions = await this.prisma.$queryRaw<any[]>`
      SELECT 
        "resourceType",
        "resourceId",
        permission
      FROM "ResourcePermission"
      WHERE "tenantId" = ${tenantId}
        AND (
          "userId" = ${userId}
          OR "userGroupId" = ANY(ARRAY[${groupIds.join(',')}]::text[])
        )
    `;

    return permissions;
  }
}
