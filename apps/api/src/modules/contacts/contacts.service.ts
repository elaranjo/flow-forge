import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { CreateContactDto, UpdateContactDto } from './contacts.dto';

@Injectable()
export class ContactsService {
  constructor(private prisma: PrismaService) {}

  async findAll(tenantId: string) {
    return this.prisma.contact.findMany({
      where: { tenantId },
      include: {
        company: true,
        leads: true,
        deals: true,
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async findOne(id: string, tenantId: string) {
    return this.prisma.contact.findFirst({
      where: { id, tenantId },
      include: {
        company: true,
        leads: true,
        deals: true,
      },
    });
  }

  async create(data: CreateContactDto, tenantId: string) {
    return this.prisma.contact.create({
      data: {
        ...data,
        tenantId,
      },
    });
  }

  async update(id: string, data: UpdateContactDto, tenantId: string) {
    return this.prisma.contact.update({
      where: { id, tenantId },
      data,
    });
  }

  async delete(id: string, tenantId: string) {
    return this.prisma.contact.delete({
      where: { id, tenantId },
    });
  }
}
