import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import type {
  CreateTagInput,
  UpdateTagInput,
  TagIdInput,
  AssignTagInput,
  RemoveTagInput,
  GetEntityTagsInput,
} from './tags.dto';

@Injectable()
export class TagsService {
  constructor(private readonly prisma: PrismaService) {}

  async list(tenantId: string | null) {
    if (!tenantId) {
      throw new Error('Tenant ID is required');
    }

    return this.prisma.tag.findMany({
      where: { tenantId },
      orderBy: { name: 'asc' },
      include: {
        _count: {
          select: {
            leads: true,
            deals: true,
            companies: true,
          },
        },
      },
    });
  }

  async get(input: TagIdInput, tenantId: string | null) {
    if (!tenantId) {
      throw new Error('Tenant ID is required');
    }

    return this.prisma.tag.findFirst({
      where: {
        id: input.id,
        tenantId,
      },
      include: {
        _count: {
          select: {
            leads: true,
            deals: true,
            companies: true,
          },
        },
      },
    });
  }

  async create(input: CreateTagInput, tenantId: string | null) {
    if (!tenantId) {
      throw new Error('Tenant ID is required');
    }

    return this.prisma.tag.create({
      data: {
        name: input.name,
        color: input.color,
        tenantId,
      },
    });
  }

  async update(input: UpdateTagInput, tenantId: string | null) {
    if (!tenantId) {
      throw new Error('Tenant ID is required');
    }

    return this.prisma.tag.update({
      where: {
        id: input.id,
        tenantId,
      },
      data: {
        ...(input.name && { name: input.name }),
        ...(input.color !== undefined && { color: input.color }),
      },
    });
  }

  async remove(input: TagIdInput, tenantId: string | null) {
    if (!tenantId) {
      throw new Error('Tenant ID is required');
    }

    await this.prisma.tag.delete({
      where: {
        id: input.id,
        tenantId,
      },
    });

    return { success: true };
  }

  async assignTag(input: AssignTagInput, tenantId: string | null) {
    if (!tenantId) {
      throw new Error('Tenant ID is required');
    }

    // Verify tag belongs to tenant
    const tag = await this.prisma.tag.findFirst({
      where: { id: input.tagId, tenantId },
    });

    if (!tag) {
      throw new Error('Tag not found');
    }

    switch (input.entityType) {
      case 'LEAD':
        return this.prisma.leadTag.create({
          data: {
            leadId: input.entityId,
            tagId: input.tagId,
          },
        });
      case 'DEAL':
        return this.prisma.dealTag.create({
          data: {
            dealId: input.entityId,
            tagId: input.tagId,
          },
        });
      case 'COMPANY':
        return this.prisma.companyTag.create({
          data: {
            companyId: input.entityId,
            tagId: input.tagId,
          },
        });
    }
  }

  async removeTag(input: RemoveTagInput, tenantId: string | null) {
    if (!tenantId) {
      throw new Error('Tenant ID is required');
    }

    switch (input.entityType) {
      case 'LEAD':
        await this.prisma.leadTag.deleteMany({
          where: {
            leadId: input.entityId,
            tagId: input.tagId,
          },
        });
        break;
      case 'DEAL':
        await this.prisma.dealTag.deleteMany({
          where: {
            dealId: input.entityId,
            tagId: input.tagId,
          },
        });
        break;
      case 'COMPANY':
        await this.prisma.companyTag.deleteMany({
          where: {
            companyId: input.entityId,
            tagId: input.tagId,
          },
        });
        break;
    }

    return { success: true };
  }

  async getEntityTags(input: GetEntityTagsInput, tenantId: string | null) {
    if (!tenantId) {
      throw new Error('Tenant ID is required');
    }

    switch (input.entityType) {
      case 'LEAD':
        const leadTags = await this.prisma.leadTag.findMany({
          where: { leadId: input.entityId },
          include: { tag: true },
        });
        return leadTags.map((lt) => lt.tag);
      case 'DEAL':
        const dealTags = await this.prisma.dealTag.findMany({
          where: { dealId: input.entityId },
          include: { tag: true },
        });
        return dealTags.map((dt) => dt.tag);
      case 'COMPANY':
        const companyTags = await this.prisma.companyTag.findMany({
          where: { companyId: input.entityId },
          include: { tag: true },
        });
        return companyTags.map((ct) => ct.tag);
    }
  }
}
