import { BadRequestException, ForbiddenException, Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import type { LeadExportSchema } from './leads.dto';
import type { z } from 'zod';

type LeadExportInput = z.infer<typeof LeadExportSchema>;
const fieldLabels: Record<string, string> = {
  id: 'ID', name: 'Nome', email: 'E-mail', company: 'Empresa', status: 'Status', score: 'Pontuação',
  ownerId: 'Responsável ID', companyId: 'Empresa ID', contactId: 'Contato ID', createdAt: 'Criado em', updatedAt: 'Atualizado em',
};

@Injectable()
export class LeadExportsService {
  constructor(private readonly prisma: PrismaService) {}

  async *streamCsv(params: { tenantId: string; userId: string; input: LeadExportInput }): AsyncGenerator<string> {
    const actor = await this.prisma.user.findFirst({ where: { id: params.userId, tenantId: params.tenantId }, select: { id: true } });
    if (!actor) throw new ForbiddenException('O usuário não pertence ao tenant atual.');
    const customFieldIds = params.input.fields.filter((field) => field.startsWith('custom:')).map((field) => field.slice('custom:'.length));
    const definitions = customFieldIds.length ? await this.prisma.customFieldDefinition.findMany({
      where: { tenantId: params.tenantId, entityType: 'LEAD', id: { in: customFieldIds } },
      select: { id: true, name: true, label: true },
    }) : [];
    if (definitions.length !== new Set(customFieldIds).size) throw new BadRequestException('Um ou mais campos personalizados não pertencem ao tenant atual.');
    const definitionsById = new Map(definitions.map((definition) => [definition.id, definition]));
    const where = this.buildWhere(params.input.filters, params.tenantId);
    const total = await this.prisma.lead.count({ where });
    const configuredMax = Number(process.env.LEAD_EXPORT_MAX_ROWS);
    const maxRows = Number.isFinite(configuredMax) && configuredMax > 0 ? Math.floor(configuredMax) : 100_000;
    if (total > maxRows) throw new BadRequestException(`A exportação excede o limite configurado de ${maxRows} leads. Refine os filtros.`);
    await this.prisma.auditLog.create({
      data: {
        tenantId: params.tenantId,
        userId: params.userId,
        action: 'LEAD_EXPORT',
        entityType: 'LEAD',
        metadata: { filters: this.auditFilters(params.input.filters), fields: params.input.fields, totalRows: total } as Prisma.InputJsonObject,
        gdprRelevant: true,
      },
    });

    const headers = params.input.fields.map((field) => fieldLabels[field] ?? definitionsById.get(field.slice('custom:'.length))?.label ?? definitionsById.get(field.slice('custom:'.length))?.name ?? field);
    yield `\uFEFF${headers.map((header) => this.csvCell(header)).join(',')}\r\n`;
    const select: Prisma.LeadSelect = { id: true, ...Object.fromEntries(params.input.fields.filter((field) => !field.startsWith('custom:')).map((field) => [field, true])) } as Prisma.LeadSelect;
    let offset = 0;
    const pageSize = 500;
    while (offset < total) {
      const leads = await this.prisma.lead.findMany({ where, select, orderBy: [{ createdAt: 'asc' }, { id: 'asc' }], take: pageSize, skip: offset });
      if (!leads.length) break;
      const customValues = customFieldIds.length ? await this.prisma.customFieldValue.findMany({
        where: { leadId: { in: leads.map((lead) => lead.id) }, customFieldDefinitionId: { in: customFieldIds } },
        select: { leadId: true, customFieldDefinitionId: true, value: true },
      }) : [];
      const customByKey = new Map(customValues.map((value) => [`${value.leadId}:${value.customFieldDefinitionId}`, value.value]));
      for (const lead of leads) {
        const record = lead as Record<string, unknown>;
        const cells = params.input.fields.map((field) => {
          if (field.startsWith('custom:')) return customByKey.get(`${lead.id}:${field.slice('custom:'.length)}`) ?? '';
          const value = record[field];
          return value instanceof Date ? value.toISOString() : value ?? '';
        });
        yield `${cells.map((cell) => this.csvCell(cell)).join(',')}\r\n`;
      }
      offset += leads.length;
    }
  }

  async auditDeniedAttempt(params: { tenantId: string; userId?: string; input?: unknown; ipAddress?: string; userAgent?: string }): Promise<void> {
    await this.prisma.auditLog.create({
      data: {
        tenantId: params.tenantId,
        userId: params.userId,
        action: 'LEAD_EXPORT_DENIED',
        entityType: 'LEAD',
        metadata: { filters: (params.input as { filters?: unknown } | undefined)?.filters ?? null, requestedFields: (params.input as { fields?: unknown } | undefined)?.fields ?? null },
        ipAddress: params.ipAddress,
        userAgent: params.userAgent,
        gdprRelevant: true,
      },
    });
  }

  private buildWhere(filters: LeadExportInput['filters'], tenantId: string): Prisma.LeadWhereInput {
    const { status, ownerId, search, company, createdAfter, createdBefore, minScore, maxScore } = filters;
    return {
      tenantId,
      mergedIntoId: null,
      ...(status ? { status } : {}),
      ...(ownerId ? { ownerId } : {}),
      ...(company ? { company } : {}),
      ...(minScore !== undefined || maxScore !== undefined ? { score: { ...(minScore !== undefined ? { gte: minScore } : {}), ...(maxScore !== undefined ? { lte: maxScore } : {}) } } : {}),
      ...(createdAfter || createdBefore ? { createdAt: { ...(createdAfter ? { gte: createdAfter } : {}), ...(createdBefore ? { lte: createdBefore } : {}) } } : {}),
      ...(search ? { OR: [{ name: { contains: search, mode: 'insensitive' } }, { email: { contains: search, mode: 'insensitive' } }, { company: { contains: search, mode: 'insensitive' } }] } : {}),
    };
  }

  private csvCell(value: unknown): string {
    const text = String(value ?? '');
    const safe = /^[\u0000-\u0020]*[=+\-@]/.test(text) ? `'${text}` : text;
    return `"${safe.replace(/"/g, '""')}"`;
  }

  private auditFilters(filters: LeadExportInput['filters']): Record<string, unknown> {
    return Object.fromEntries(Object.entries(filters).map(([key, value]) => [key, value instanceof Date ? value.toISOString() : value]));
  }
}
