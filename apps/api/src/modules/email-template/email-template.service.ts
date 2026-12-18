import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import type {
  CreateEmailTemplateInput,
  UpdateEmailTemplateInput,
  EmailTemplateIdInput,
} from './email-template.dto';

@Injectable()
export class EmailTemplateService {
  constructor(private readonly prisma: PrismaService) {}

  async list(tenantId: string | null) {
    if (!tenantId) throw new Error('Tenant ID is required');

    return this.prisma.emailTemplate.findMany({
      where: { tenantId },
      orderBy: { createdAt: 'desc' },
    });
  }

  async get(input: EmailTemplateIdInput, tenantId: string | null) {
    if (!tenantId) throw new Error('Tenant ID is required');

    return this.prisma.emailTemplate.findFirst({
      where: { id: input.id, tenantId },
    });
  }

  async create(input: CreateEmailTemplateInput, tenantId: string | null) {
    if (!tenantId) throw new Error('Tenant ID is required');

    return this.prisma.emailTemplate.create({
      data: {
        name: input.name,
        subject: input.subject,
        htmlBody: input.htmlBody,
        variables: input.variables ?? [],
        tenantId,
      },
    });
  }

  async update(input: UpdateEmailTemplateInput, tenantId: string | null) {
    if (!tenantId) throw new Error('Tenant ID is required');

    const template = await this.prisma.emailTemplate.findFirst({
      where: { id: input.id, tenantId },
    });

    if (!template) {
      throw new Error('Email template not found');
    }

    return this.prisma.emailTemplate.update({
      where: { id: input.id },
      data: {
        name: input.name,
        subject: input.subject,
        htmlBody: input.htmlBody,
        variables: input.variables ?? [],
      },
    });
  }

  async remove(input: EmailTemplateIdInput, tenantId: string | null) {
    if (!tenantId) throw new Error('Tenant ID is required');

    const template = await this.prisma.emailTemplate.findFirst({
      where: { id: input.id, tenantId },
    });

    if (!template) {
      throw new Error('Email template not found');
    }

    await this.prisma.emailTemplate.delete({ where: { id: input.id } });
    return { success: true };
  }
}
