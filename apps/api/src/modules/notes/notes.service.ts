import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import type {
  CreateNoteInput,
  UpdateNoteInput,
  NoteIdInput,
  GetEntityNotesInput,
} from './notes.dto';

@Injectable()
export class NotesService {
  constructor(private readonly prisma: PrismaService) {}

  async list(tenantId: string | null) {
    if (!tenantId) {
      throw new Error('Tenant ID is required');
    }

    return this.prisma.note.findMany({
      where: { tenantId },
      orderBy: { createdAt: 'desc' },
      include: {
        author: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
      },
    });
  }

  async get(input: NoteIdInput, tenantId: string | null) {
    if (!tenantId) {
      throw new Error('Tenant ID is required');
    }

    return this.prisma.note.findFirst({
      where: {
        id: input.id,
        tenantId,
      },
      include: {
        author: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
      },
    });
  }

  async create(input: CreateNoteInput, tenantId: string | null, userId: string | null) {
    if (!tenantId || !userId) {
      throw new Error('Tenant ID and User ID are required');
    }

    const data: any = {
      content: input.content,
      tenantId,
      authorId: userId,
    };

    // Set the appropriate entity relation
    switch (input.entityType) {
      case 'LEAD':
        data.leadId = input.entityId;
        break;
      case 'DEAL':
        data.dealId = input.entityId;
        break;
      case 'COMPANY':
        data.companyId = input.entityId;
        break;
      case 'CONTACT':
        data.contactId = input.entityId;
        break;
    }

    return this.prisma.note.create({
      data,
      include: {
        author: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
      },
    });
  }

  async update(input: UpdateNoteInput, tenantId: string | null, userId: string | null) {
    if (!tenantId || !userId) {
      throw new Error('Tenant ID and User ID are required');
    }

    // Verify note belongs to tenant and user is the author
    const note = await this.prisma.note.findFirst({
      where: {
        id: input.id,
        tenantId,
        authorId: userId,
      },
    });

    if (!note) {
      throw new Error('Note not found or you do not have permission to edit it');
    }

    return this.prisma.note.update({
      where: { id: input.id },
      data: {
        content: input.content,
      },
      include: {
        author: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
      },
    });
  }

  async remove(input: NoteIdInput, tenantId: string | null, userId: string | null) {
    if (!tenantId || !userId) {
      throw new Error('Tenant ID and User ID are required');
    }

    // Verify note belongs to tenant and user is the author
    const note = await this.prisma.note.findFirst({
      where: {
        id: input.id,
        tenantId,
        authorId: userId,
      },
    });

    if (!note) {
      throw new Error('Note not found or you do not have permission to delete it');
    }

    await this.prisma.note.delete({
      where: { id: input.id },
    });

    return { success: true };
  }

  async getEntityNotes(input: GetEntityNotesInput, tenantId: string | null) {
    if (!tenantId) {
      throw new Error('Tenant ID is required');
    }

    const where: any = { tenantId };

    switch (input.entityType) {
      case 'LEAD':
        where.leadId = input.entityId;
        break;
      case 'DEAL':
        where.dealId = input.entityId;
        break;
      case 'COMPANY':
        where.companyId = input.entityId;
        break;
      case 'CONTACT':
        where.contactId = input.entityId;
        break;
    }

    return this.prisma.note.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      include: {
        author: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
      },
    });
  }
}
