import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { createHash } from 'node:crypto';
import { CustomFieldEntityType, CustomFieldType, LeadImportBatchStatus, LeadImportDecision, LeadImportRowStatus, LeadStatus, Prisma, TenantPlan } from '@prisma/client';
import { parse } from 'csv-parse/sync';
import { z } from 'zod';
import { PrismaService } from '../../prisma/prisma.service';
import type { ConfirmLeadImportInput } from './leads.dto';
import { LeadMergesService } from './lead-merges.service';
import { LeadAssignmentService } from './lead-assignment.service';

type LeadImportCandidate = {
  id: string;
  name: string;
  email: string | null;
  company: string | null;
  status: LeadStatus;
  score: number;
  ownerId: string | null;
  companyId: string | null;
  contactId: string | null;
  customFields: Record<string, string>;
  match: 'EMAIL' | 'NAME_COMPANY';
};

@Injectable()
export class LeadImportService implements OnModuleInit, OnModuleDestroy {
  private cleanupTimer?: NodeJS.Timeout;

  constructor(
    private readonly prisma: PrismaService,
    private readonly leadMergesService: LeadMergesService,
    private readonly leadAssignmentService: LeadAssignmentService,
  ) {}

  onModuleInit(): void {
    this.cleanupTimer = setInterval(() => { void this.cleanupExpiredStaging().catch(() => undefined); }, 60 * 60 * 1000);
    this.cleanupTimer.unref();
  }

  onModuleDestroy(): void {
    if (this.cleanupTimer) clearInterval(this.cleanupTimer);
  }

  async cleanupExpiredStaging(): Promise<number> {
    const deleted = await this.prisma.leadImportBatch.deleteMany({
      where: {
        expiresAt: { lt: new Date() },
        status: { in: [LeadImportBatchStatus.PREVIEW_READY, LeadImportBatchStatus.EXPIRED] },
      },
    });
    return deleted.count;
  }

  async createPreview(params: {
    fileName: string;
    fileBuffer: Buffer;
    mapping: Record<string, string>;
    idempotencyKey: string;
    tenantId: string;
    userId: string;
    isRoot: boolean;
  }): Promise<{
    batchId: string;
    status: LeadImportBatchStatus;
    totalRows: number;
    validRows: number;
    invalidRows: number;
    expiresAt: Date;
    rows: Array<{ id: string; lineNumber: number; sourceValues: Record<string, string>; mappedValues: Record<string, unknown>; status: LeadImportRowStatus; error: string | null; candidates: LeadImportCandidate[] }>;
  }> {
    await this.cleanupExpiredStaging();
    const filename = params.fileName.trim();
    if (!filename.toLowerCase().endsWith('.csv')) {
      throw new BadRequestException('Envie um arquivo com extensão .csv.');
    }
    if (params.fileBuffer.length === 0) {
      throw new BadRequestException('O arquivo CSV está vazio.');
    }
    if (!params.idempotencyKey || params.idempotencyKey.length > 128) {
      throw new BadRequestException('A chave de idempotência da importação é inválida.');
    }

    const tenant = await this.prisma.tenant.findUnique({ where: { id: params.tenantId }, select: { id: true, plan: true } });
    if (!tenant || (!params.isRoot && tenant.plan === TenantPlan.ESSENTIAL)) {
      throw new ForbiddenException('Importação de leads não está disponível para este tenant.');
    }
    const user = await this.prisma.user.findFirst({ where: { id: params.userId, tenantId: params.tenantId }, select: { id: true } });
    if (!user && !params.isRoot) {
      throw new ForbiddenException('O usuário não pertence ao tenant selecionado.');
    }

    const hash = createHash('sha256').update(params.fileBuffer).digest('hex');
    const existing = await this.prisma.leadImportBatch.findUnique({
      where: { tenantId_idempotencyKey: { tenantId: params.tenantId, idempotencyKey: params.idempotencyKey } },
      include: { rows: { orderBy: { lineNumber: 'asc' } } },
    });
    if (existing) {
      if (existing.contentHash !== hash) {
        throw new BadRequestException('Esta chave de idempotência já foi usada com outro arquivo.');
      }
      return this.toPreview(existing);
    }

    const records = this.parseCsv(params.fileBuffer);
    const headers = Object.keys(records[0] ?? {});
    if (headers.length === 0) {
      throw new BadRequestException('O CSV precisa conter um cabeçalho e ao menos uma linha de dados.');
    }
    const mapping = this.validateMapping(params.mapping, headers);
    const customFieldIds = Object.values(mapping)
      .filter((target) => target.startsWith('custom:'))
      .map((target) => target.slice('custom:'.length));
    const customDefinitions = await this.prisma.customFieldDefinition.findMany({
          where: { tenantId: params.tenantId, entityType: CustomFieldEntityType.LEAD },
          select: { id: true, name: true, type: true, options: true, required: true },
        })
    const mappedDefinitions = customDefinitions.filter((definition) => customFieldIds.includes(definition.id));
    if (mappedDefinitions.length !== new Set(customFieldIds).size) {
      throw new BadRequestException('O mapeamento contém campo personalizado inexistente ou de outro tenant.');
    }
    if (customDefinitions.some((definition) => definition.required && !customFieldIds.includes(definition.id))) {
      throw new BadRequestException('Mapeie todos os campos personalizados obrigatórios antes de continuar.');
    }

    const maxRows = this.maxRows();
    if (records.length > maxRows) {
      throw new BadRequestException(`O CSV excede o limite configurado de ${maxRows} linhas.`);
    }
    const rows = records.map((sourceValues, index) => {
      const lineNumber = index + 2;
      const mapped = this.mapAndValidateRow(sourceValues, mapping, customDefinitions);
      return {
        lineNumber,
        sourceValues: sourceValues as Prisma.InputJsonObject,
        mappedValues: mapped.values as Prisma.InputJsonObject,
        status: mapped.error ? LeadImportRowStatus.INVALID : LeadImportRowStatus.READY,
        error: mapped.error,
      };
    });
    const candidates = await this.findDuplicateCandidates(rows, params.tenantId, customDefinitions.map((definition) => definition.id));
    const stagedRows = rows.map((row, index) => {
      const exactEmailMatches = candidates[index].filter((candidate) => candidate.match === 'EMAIL');
      return {
        ...row,
        ...(exactEmailMatches.length === 1 ? { candidateLeadId: exactEmailMatches[0].id } : {}),
        result: { candidates: candidates[index] } as Prisma.InputJsonObject,
      };
    });

    const expiresAt = new Date(Date.now() + this.stagingTtlHours() * 60 * 60 * 1000);
    let batch;
    try {
      batch = await this.prisma.$transaction(async (tx) => {
        const createdBatch = await tx.leadImportBatch.create({
          data: {
            tenantId: params.tenantId,
            createdById: params.userId,
            status: LeadImportBatchStatus.PREVIEW_READY,
            filename,
            contentHash: hash,
            idempotencyKey: params.idempotencyKey,
            fieldMapping: mapping,
            expiresAt,
            rows: { createMany: { data: stagedRows } },
          },
          include: { rows: { orderBy: { lineNumber: 'asc' } } },
        });
        return createdBatch;
      });
    } catch (error) {
      if ((error as { code?: string })?.code === 'P2002') {
        const racedBatch = await this.prisma.leadImportBatch.findUnique({
          where: { tenantId_idempotencyKey: { tenantId: params.tenantId, idempotencyKey: params.idempotencyKey } },
          include: { rows: { orderBy: { lineNumber: 'asc' } } },
        });
        if (racedBatch?.contentHash === hash) return this.toPreview(racedBatch);
      }
      throw error;
    }

    return this.toPreview(batch);
  }

  private async findDuplicateCandidates(
    rows: Array<{ mappedValues: Prisma.InputJsonObject }>,
    tenantId: string,
    customFieldDefinitionIds: string[],
  ): Promise<Array<LeadImportCandidate[]>> {
    const emails = [...new Set(rows.map((row) => row.mappedValues.email).filter((value): value is string => typeof value === 'string' && value.length > 0))];
    const names = [...new Set(rows.map((row) => row.mappedValues.name).filter((value): value is string => typeof value === 'string' && value.length > 0))];
    const leads = emails.length || names.length
      ? await this.prisma.lead.findMany({
          where: {
            tenantId,
            OR: [
              ...(emails.length ? [{ email: { in: emails, mode: 'insensitive' as const } }] : []),
              ...(names.length ? [{ name: { in: names, mode: 'insensitive' as const } }] : []),
            ],
          },
          select: { id: true, name: true, email: true, company: true, status: true, score: true, ownerId: true, companyId: true, contactId: true },
          take: 50_000,
        })
      : [];
    const normalize = (value: string | null | undefined) => value?.trim().toLocaleLowerCase('en-US') ?? '';
    const candidates = rows.map((row) => {
      const email = normalize(typeof row.mappedValues.email === 'string' ? row.mappedValues.email : null);
      const name = normalize(typeof row.mappedValues.name === 'string' ? row.mappedValues.name : null);
      const company = normalize(typeof row.mappedValues.company === 'string' ? row.mappedValues.company : null);
      const exact = email ? leads.filter((lead) => normalize(lead.email) === email) : [];
      if (exact.length) return exact.map((lead) => ({ ...lead, match: 'EMAIL' as const }));
      if (!name || !company) return [];
      return leads.filter((lead) => normalize(lead.name) === name && normalize(lead.company) === company)
        .map((lead) => ({ ...lead, match: 'NAME_COMPANY' as const }));
    });
    const candidateIds = [...new Set(candidates.flat().map((candidate) => candidate.id))];
    const customFieldsByLead = new Map<string, Record<string, string>>();
    if (candidateIds.length && customFieldDefinitionIds.length) {
      const values = await this.prisma.customFieldValue.findMany({
        where: { leadId: { in: candidateIds }, customFieldDefinitionId: { in: customFieldDefinitionIds } },
        select: { leadId: true, customFieldDefinitionId: true, value: true },
      });
      for (const value of values) {
        if (!value.leadId) continue;
        const fields = customFieldsByLead.get(value.leadId) ?? {};
        fields[value.customFieldDefinitionId] = value.value;
        customFieldsByLead.set(value.leadId, fields);
      }
    }
    return candidates.map((rowCandidates) => rowCandidates.map((candidate) => ({
      ...candidate,
      customFields: customFieldsByLead.get(candidate.id) ?? {},
    })));
  }

  private parseCsv(buffer: Buffer): Array<Record<string, string>> {
    try {
      const records = parse(buffer, {
        bom: true,
        delimiter: this.detectDelimiter(buffer),
        columns: (header: string[]) => {
          const normalized = header.map((column) => column.trim());
          if (normalized.some((column) => !column) || new Set(normalized).size !== normalized.length) {
            throw new BadRequestException('O CSV contém cabeçalhos vazios ou repetidos.');
          }
          return normalized;
        },
        skip_empty_lines: true,
        trim: true,
        relax_column_count: false,
        max_record_size: 1024 * 1024,
      }) as Array<Record<string, string>>;
      if (records.length === 0) throw new BadRequestException('O CSV precisa conter um cabeçalho e ao menos uma linha de dados.');
      return records;
    } catch (error) {
      if (error instanceof BadRequestException) throw error;
      throw new BadRequestException('Não foi possível interpretar o CSV. Confira delimitadores, cabeçalho e quantidade de colunas.');
    }
  }

  private detectDelimiter(buffer: Buffer): string {
    const firstLine = buffer.toString('utf8').replace(/^\uFEFF/, '').split(/\r?\n/, 1)[0] ?? '';
    const counts = new Map<string, number>([[',', 0], [';', 0], ['\t', 0]]);
    let quoted = false;
    for (let index = 0; index < firstLine.length; index += 1) {
      const character = firstLine[index];
      if (character === '"') {
        if (quoted && firstLine[index + 1] === '"') index += 1;
        else quoted = !quoted;
      } else if (!quoted && counts.has(character)) {
        counts.set(character, (counts.get(character) ?? 0) + 1);
      }
    }
    return [...counts.entries()].sort((left, right) => right[1] - left[1])[0]?.[0] ?? ',';
  }

  private validateMapping(mappingInput: Record<string, string>, headers: string[]): Record<string, string> {
    const mapping = z.record(z.string().trim().min(1), z.string().trim().min(1)).safeParse(mappingInput);
    if (!mapping.success) throw new BadRequestException('O mapeamento de colunas é inválido.');
    const entries = Object.entries(mapping.data);
    if (!entries.some(([, target]) => target === 'name')) {
      throw new BadRequestException('Mapeie uma coluna para Nome para continuar.');
    }
    if (entries.some(([header]) => !headers.includes(header))) {
      throw new BadRequestException('O mapeamento inclui uma coluna que não existe no CSV.');
    }
    const targets = entries.map(([, target]) => target);
    if (new Set(targets).size !== targets.length) {
      throw new BadRequestException('Cada campo do CRM só pode receber uma coluna do CSV.');
    }
    const supported = new Set(['name', 'email', 'company', 'status', 'score', 'ownerId']);
    if (targets.some((target) => !supported.has(target) && !/^custom:[A-Za-z0-9_-]+$/.test(target))) {
      throw new BadRequestException('O mapeamento contém um campo de destino não suportado.');
    }
    return mapping.data;
  }

  private mapAndValidateRow(
    sourceValues: Record<string, string>,
    mapping: Record<string, string>,
    definitions: Array<{ id: string; name: string; type: CustomFieldType; options: unknown; required: boolean }>,
  ): { values: Record<string, unknown>; error: string | null } {
    const values: Record<string, unknown> = { customFields: {} };
    const errors: string[] = [];
    for (const [header, target] of Object.entries(mapping)) {
      const raw = sourceValues[header]?.trim() ?? '';
      if (target.startsWith('custom:')) {
        const id = target.slice('custom:'.length);
        const definition = definitions.find((item) => item.id === id);
        if (definition) {
          (values.customFields as Record<string, string>)[id] = raw;
          if (definition.required && !raw) errors.push(`Campo obrigatório "${definition.name}" vazio`);
          if (raw && !this.isValidCustomValue(definition, raw)) errors.push(`Valor inválido para "${definition.name}"`);
        }
        continue;
      }
      if (target === 'email') {
        if (raw && !z.string().email().safeParse(raw).success) errors.push('E-mail inválido');
        values.email = raw ? raw.toLowerCase() : null;
      } else if (target === 'status') {
        const status = raw.toUpperCase();
        if (raw && !Object.values(LeadStatus).includes(status as LeadStatus)) errors.push('Status de lead inválido');
        else if (raw) values.status = status;
      } else if (target === 'score') {
        const score = Number(raw);
        if (raw && (!Number.isInteger(score) || score < 0)) errors.push('Pontuação deve ser um inteiro não negativo');
        else if (raw) values.score = score;
      } else if (target === 'name' || target === 'company' || target === 'ownerId') {
        if (raw) values[target] = raw;
      }
    }
    const name = typeof values.name === 'string' ? values.name : '';
    if (name.length < 2) errors.push('Nome é obrigatório e deve ter ao menos 2 caracteres');
    return { values, error: errors.length ? [...new Set(errors)].join('; ') : null };
  }

  private isValidCustomValue(
    definition: { type: CustomFieldType; options: unknown },
    value: string,
  ): boolean {
    switch (definition.type) {
      case CustomFieldType.NUMBER:
        return value.length > 0 && Number.isFinite(Number(value));
      case CustomFieldType.DATE:
        return !Number.isNaN(Date.parse(value));
      case CustomFieldType.BOOLEAN:
        return ['true', 'false', '1', '0', 'yes', 'no', 'sim', 'não', 'nao'].includes(value.toLowerCase());
      case CustomFieldType.SELECT:
      case CustomFieldType.MULTISELECT: {
        const options = Array.isArray(definition.options) ? definition.options.map(String) : [];
        if (definition.type === CustomFieldType.MULTISELECT) {
          const selected = value.split('|').map((item) => item.trim()).filter(Boolean);
          return selected.length > 0 && selected.every((item) => options.includes(item));
        }
        return options.includes(value);
      }
      case CustomFieldType.TEXT:
        return true;
    }
  }

  private maxRows(): number {
    const configured = Number(process.env.LEAD_IMPORT_MAX_ROWS);
    return Number.isFinite(configured) && configured > 0 ? Math.floor(configured) : 25_000;
  }

  private stagingTtlHours(): number {
    const configured = Number(process.env.LEAD_IMPORT_STAGING_TTL_HOURS);
    return Number.isFinite(configured) && configured > 0 ? Math.min(Math.floor(configured), 720) : 24;
  }

  private toPreview(batch: any) {
    const rows = batch.rows.map((row: any) => ({
      id: row.id as string,
      lineNumber: row.lineNumber,
      sourceValues: row.sourceValues as Record<string, string>,
      mappedValues: row.mappedValues as Record<string, unknown>,
      status: row.status as LeadImportRowStatus,
      error: row.error as string | null,
      candidates: ((row.result as { candidates?: LeadImportCandidate[] } | null)?.candidates ?? []),
    }));
    return {
      batchId: batch.id as string,
      status: batch.status as LeadImportBatchStatus,
      totalRows: rows.length,
      validRows: rows.filter((row: any) => row.status === LeadImportRowStatus.READY).length,
      invalidRows: rows.filter((row: any) => row.status === LeadImportRowStatus.INVALID).length,
      expiresAt: batch.expiresAt as Date,
      rows,
    };
  }

  async confirmImport(input: ConfirmLeadImportInput, tenantId: string, userId: string) {
    const batch = await this.prisma.leadImportBatch.findFirst({
      where: { id: input.batchId, tenantId },
      include: { rows: { orderBy: { lineNumber: 'asc' } } },
    });
    if (!batch) throw new NotFoundException('Lote de importação não encontrado neste tenant.');
    if (batch.status === LeadImportBatchStatus.COMPLETED) return batch.result;
    if (batch.expiresAt <= new Date()) {
      await this.prisma.leadImportBatch.update({ where: { id: batch.id }, data: { status: LeadImportBatchStatus.EXPIRED } });
      throw new ConflictException('A prévia expirou. Envie o arquivo novamente para gerar outra prévia.');
    }
    if (batch.status !== LeadImportBatchStatus.PREVIEW_READY && batch.status !== LeadImportBatchStatus.FAILED) {
      throw new ConflictException('Este lote já está sendo processado ou não pode ser confirmado.');
    }

    const decisions = new Map(input.decisions.map((item) => [item.rowId, item]));
    if (decisions.size !== input.decisions.length) throw new BadRequestException('Uma linha foi incluída mais de uma vez nas decisões.');
    const readyRows = batch.rows.filter((row) => row.status === LeadImportRowStatus.READY);
    if (readyRows.some((row) => !decisions.has(row.id)) || [...decisions.keys()].some((id) => !readyRows.some((row) => row.id === id))) {
      throw new BadRequestException('Envie exatamente uma decisão para cada linha válida da prévia.');
    }

    const claim = await this.prisma.leadImportBatch.updateMany({
      where: { id: batch.id, tenantId, status: batch.status },
      data: { status: LeadImportBatchStatus.PROCESSING, confirmedAt: new Date() },
    });
    if (claim.count !== 1) throw new ConflictException('Este lote já foi confirmado por outra requisição.');

    const outcomes: Array<{ rowId: string; lineNumber: number; decision: string | null; status: string; leadId?: string; error?: string }> = batch.rows
      .filter((row) => row.status === LeadImportRowStatus.INVALID)
      .map((row) => ({ rowId: row.id, lineNumber: row.lineNumber, decision: null, status: 'REJECTED', error: row.error ?? 'Linha inválida' }));
    for (const row of readyRows) {
      if (row.status === LeadImportRowStatus.APPLIED) continue;
      const choice = decisions.get(row.id)!;
      try {
        const result = await this.applyImportDecision({
          row: { ...row, candidateLeadId: row.candidateLeadId },
          decision: choice.decision,
          sourceLeadId: choice.sourceLeadId,
          targetLeadId: choice.targetLeadId,
          fieldChoices: choice.fieldChoices,
          customFieldChoices: choice.customFieldChoices,
          batchTenantId: tenantId,
          actorId: userId,
        });
        const outcome = { rowId: row.id, lineNumber: row.lineNumber, decision: choice.decision, status: 'APPLIED', ...result };
        outcomes.push(outcome);
        await this.prisma.leadImportRow.update({
          where: { id: row.id },
          data: { decision: choice.decision as LeadImportDecision, targetLeadId: result.leadId ?? choice.targetLeadId, status: LeadImportRowStatus.APPLIED, result: outcome as Prisma.InputJsonObject },
        });
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Falha ao aplicar a decisão.';
        const outcome = { rowId: row.id, lineNumber: row.lineNumber, decision: choice.decision, status: 'FAILED', error: message };
        outcomes.push(outcome);
        await this.prisma.leadImportRow.update({ where: { id: row.id }, data: { decision: choice.decision as LeadImportDecision, error: message, result: outcome as Prisma.InputJsonObject } });
      }
    }
    const result = {
      totalRows: batch.rows.length,
      created: outcomes.filter((item) => item.status === 'APPLIED' && item.decision === 'CREATE').length,
      updated: outcomes.filter((item) => item.status === 'APPLIED' && item.decision === 'UPDATE').length,
      merged: outcomes.filter((item) => item.status === 'APPLIED' && item.decision === 'MERGE').length,
      ignored: outcomes.filter((item) => item.status === 'APPLIED' && item.decision === 'IGNORE').length,
      failed: outcomes.filter((item) => item.status === 'FAILED' || item.status === 'REJECTED').length,
      rows: outcomes,
      impact: await this.buildImportImpact(tenantId, outcomes),
    };
    await this.prisma.leadImportBatch.update({ where: { id: batch.id }, data: { status: LeadImportBatchStatus.COMPLETED, result, completedAt: new Date() } });
    await this.prisma.leadImportRow.deleteMany({ where: { batchId: batch.id } });
    return result;
  }

  private async buildImportImpact(tenantId: string, outcomes: Array<{ decision: string | null; status: string; leadId?: string; ownerId?: string | null }>) {
    const leadIds = [...new Set(outcomes.flatMap((outcome) => outcome.status === 'APPLIED' && outcome.leadId ? [outcome.leadId] : []))];
    const createdIds = [...new Set(outcomes.flatMap((outcome) => outcome.status === 'APPLIED' && outcome.decision === 'CREATE' && outcome.leadId ? [outcome.leadId] : []))];
    const [tenant, leads, conversions] = await Promise.all([
      this.prisma.tenant.findUnique({ where: { id: tenantId }, select: { reportingTimezone: true } }),
      leadIds.length ? this.prisma.lead.findMany({ where: { tenantId, id: { in: leadIds } }, select: { id: true, createdAt: true, ownerId: true } }) : [],
      leadIds.length ? this.prisma.leadConversionEvent.findMany({ where: { tenantId, leadId: { in: leadIds } }, select: { leadId: true, convertedAt: true } }) : [],
    ]);
    const timezone = tenant?.reportingTimezone ?? 'UTC';
    const created = leads.filter((lead) => createdIds.includes(lead.id));
    const conversionIds = new Set(conversions.map((event) => event.leadId));
    const cohorts = new Map<string, { created: number; converted: number }>();
    for (const lead of created) {
      const parts = new Intl.DateTimeFormat('en-US', { timeZone: timezone, year: 'numeric', month: '2-digit' }).formatToParts(lead.createdAt);
      const period = `${parts.find((part) => part.type === 'year')?.value}-${parts.find((part) => part.type === 'month')?.value}`;
      const cohort = cohorts.get(period) ?? { created: 0, converted: 0 };
      cohort.created += 1;
      if (conversionIds.has(lead.id)) cohort.converted += 1;
      cohorts.set(period, cohort);
    }
    const owners = new Map<string, number>();
    for (const lead of created) if (lead.ownerId) owners.set(lead.ownerId, (owners.get(lead.ownerId) ?? 0) + 1);
    return {
      generatedAt: new Date().toISOString(),
      timezone,
      leadConversion: {
        definition: 'Leads criados entram no denominador a partir da data real de importação. Só eventos explícitos de conversão entram no numerador; o estado CSV não cria conversões retroativas.',
        includedInTotalLeads: created.length,
        excludedImportRows: outcomes.filter((outcome) => outcome.status !== 'APPLIED' || outcome.decision !== 'CREATE').length,
        currencyDimension: 'Não aplicável a leads; o modelo Lead não possui valor ou moeda.',
        byCreationPeriod: [...cohorts.entries()].sort(([left], [right]) => left.localeCompare(right)).map(([period, counts]) => ({ period, ...counts })),
      },
      ownerPerformance: {
        definition: 'Somente leads novos com ownerId entram na contagem por responsável; atualizações e mesclagens não aumentam o total de leads.',
        assignedLeadCount: [...owners.values()].reduce((sum, count) => sum + count, 0),
        withoutOwner: created.length - [...owners.values()].reduce((sum, count) => sum + count, 0),
        byOwnerId: [...owners.entries()].map(([ownerId, count]) => ({ ownerId, leadCount: count })),
      },
      updatedOrMergedExistingLeads: outcomes.filter((outcome) => outcome.status === 'APPLIED' && (outcome.decision === 'UPDATE' || outcome.decision === 'MERGE')).length,
      note: 'As métricas gerais do tenant também contêm leads anteriores ao lote. O período usa createdAt gravado no momento da importação, nunca uma data histórica inferida do CSV.',
    };
  }

  private async applyImportDecision(params: {
    row: { id: string; mappedValues: Prisma.JsonValue; candidateLeadId: string | null; result: Prisma.JsonValue | null };
    decision: 'CREATE' | 'IGNORE' | 'UPDATE' | 'MERGE';
    sourceLeadId?: string;
    targetLeadId?: string;
    fieldChoices?: Record<string, 'SOURCE' | 'TARGET'>;
    customFieldChoices?: Record<string, 'SOURCE' | 'TARGET'>;
    batchTenantId: string;
    actorId: string;
  }): Promise<{ leadId?: string; ownerId?: string | null; assignmentStatus?: 'ASSIGNED' | 'UNASSIGNED' | 'PRESERVED' }> {
    if (params.decision === 'IGNORE') return {};
    if (params.decision === 'MERGE') {
      const candidates = (params.row.result as { candidates?: Array<{ id: string }> } | null)?.candidates ?? [];
      const sourceLeadId = params.sourceLeadId ?? params.row.candidateLeadId ?? undefined;
      if (!sourceLeadId || !params.targetLeadId || !candidates.some((candidate) => candidate.id === sourceLeadId)) {
        throw new BadRequestException('Escolha um candidato existente e um lead principal para confirmar a mesclagem.');
      }
      const merged = await this.leadMergesService.merge({
        tenantId: params.batchTenantId,
        actorId: params.actorId,
        sourceLeadId,
        targetLeadId: params.targetLeadId,
        fieldChoices: params.fieldChoices,
        customFieldChoices: params.customFieldChoices,
      });
      return { leadId: merged.targetLead.id };
    }
    const values = params.row.mappedValues as Record<string, unknown>;
    const customFields = values.customFields && typeof values.customFields === 'object' ? values.customFields as Record<string, string> : {};
    const data = {
      name: String(values.name ?? ''),
      ...(typeof values.email === 'string' ? { email: values.email } : {}),
      ...(typeof values.company === 'string' ? { company: values.company } : {}),
      ...(typeof values.status === 'string' ? { status: values.status as LeadStatus } : {}),
      ...(typeof values.score === 'number' ? { score: values.score } : {}),
      ...(typeof values.ownerId === 'string' ? { ownerId: values.ownerId } : {}),
    };
    const result = await this.leadAssignmentService.runAtomically(async (tx) => {
      let resolvedLeadId: string;
      let assignedOwnerId: string | null = null;
      let assignmentStatus: 'ASSIGNED' | 'UNASSIGNED' | 'PRESERVED' = 'PRESERVED';
      if (params.decision === 'CREATE') {
        const assignment = await this.leadAssignmentService.resolveOwner(tx, params.batchTenantId, data.ownerId);
        assignedOwnerId = assignment.ownerId;
        assignmentStatus = assignment.automaticallyAssigned ? 'ASSIGNED' : assignment.ownerId ? 'PRESERVED' : 'UNASSIGNED';
        const created = await tx.lead.create({ data: { ...data, ownerId: assignment.ownerId, tenantId: params.batchTenantId } });
        resolvedLeadId = created.id;
        if (assignment.ownerId) {
          await tx.activityLog.create({ data: { entityType: 'LEAD', entityId: created.id, tenantId: params.batchTenantId, userId: params.actorId, action: assignment.automaticallyAssigned ? 'LEAD_AUTO_ASSIGNED' : 'LEAD_OWNER_ASSIGNED', metadata: { ownerId: assignment.ownerId, source: 'IMPORT' } } });
        }
      } else {
        if (!params.targetLeadId) throw new BadRequestException('Selecione o lead que será atualizado.');
        const existing = await tx.lead.findFirst({ where: { id: params.targetLeadId, tenantId: params.batchTenantId, mergedIntoId: null }, select: { id: true, ownerId: true } });
        if (!existing) throw new BadRequestException('O lead de destino não existe neste tenant ou já foi mesclado.');
        const updateData = data.ownerId
          ? { ...data, ownerId: (await this.leadAssignmentService.resolveOwner(tx, params.batchTenantId, data.ownerId)).ownerId }
          : data;
        const updated = await tx.lead.update({ where: { id: existing.id }, data: updateData });
        assignedOwnerId = data.ownerId ?? existing.ownerId;
        if (data.ownerId && data.ownerId !== existing.ownerId) {
          await tx.activityLog.create({ data: { entityType: 'LEAD', entityId: updated.id, tenantId: params.batchTenantId, userId: params.actorId, action: 'LEAD_OWNER_ASSIGNED', metadata: { from: existing.ownerId, to: data.ownerId, source: 'IMPORT' } } });
        }
        resolvedLeadId = updated.id;
      }
      for (const [customFieldDefinitionId, value] of Object.entries(customFields)) {
        await tx.customFieldValue.upsert({
          where: { customFieldDefinitionId_leadId: { customFieldDefinitionId, leadId: resolvedLeadId } },
          create: { customFieldDefinitionId, leadId: resolvedLeadId, value: String(value) },
          update: { value: String(value) },
        });
      }
      await tx.activityLog.create({ data: { entityType: 'LEAD', entityId: resolvedLeadId, tenantId: params.batchTenantId, userId: params.actorId, action: params.decision === 'CREATE' ? 'IMPORT_CREATED' : 'IMPORT_UPDATED', metadata: { importRowId: params.row.id } } });
      return { leadId: resolvedLeadId, ownerId: assignedOwnerId, assignmentStatus };
    });
    return result;
  }

  async requestImport(input: { replaceExisting?: boolean }): Promise<never> {
    if (input.replaceExisting === true) {
      throw new BadRequestException('replaceExisting=true não é mais aceito: use prévia, resolução por linha e confirmação segura.');
    }
    throw new BadRequestException('Importações por URL foram desativadas. Envie um CSV para gerar a prévia segura.');
  }
}
