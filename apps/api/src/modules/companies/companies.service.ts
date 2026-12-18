import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { CreateCompanyDto, UpdateCompanyDto } from './companies.dto';

@Injectable()
export class CompaniesService {
  constructor(private prisma: PrismaService) {}

  async findAll(tenantId: string) {
    return this.prisma.company.findMany({
      where: { tenantId },
      include: {
        contacts: true,
        leads: true,
        deals: true,
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async findOne(id: string, tenantId: string) {
    return this.prisma.company.findFirst({
      where: { id, tenantId },
      include: {
        contacts: true,
        leads: true,
        deals: true,
      },
    });
  }

  async create(data: CreateCompanyDto, tenantId: string) {
    return this.prisma.company.create({
      data: {
        ...data,
        tenantId,
      },
    });
  }

  async update(id: string, data: UpdateCompanyDto, tenantId: string) {
    return this.prisma.company.update({
      where: { id },
      data,
    });
  }

  async delete(id: string, tenantId: string) {
    return this.prisma.company.delete({
      where: { id },
    });
  }
}
