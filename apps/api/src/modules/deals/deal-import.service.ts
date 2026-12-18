import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { createHash } from 'node:crypto';
import { DealCloseDateProvenance, DealForecastCategory, DealImportDecision, DealStatus, LeadImportBatchStatus, DealImportRowStatus, Prisma, TenantPlan } from '@prisma/client';
import { parse } from 'csv-parse/sync';
import { PrismaService } from '../../prisma/prisma.service';
import type { ConfirmDealImportInput, DealImportMapping, RecordImportedCloseDateInput } from './deal-import.dto';

type CsvRow = Record<string, string>;
type MappedDeal = {
  title: string;
  value: string;
  currencyCode: string | null;
  status: DealStatus;
  expectedCloseAt: Date | null;
  closedAt: Date | null;
  ownerId: string | null;
  pipelineStageId: string | null;
  leadId: string | null;
  companyId: string | null;
  contactId: string | null;
  forecastCategory: DealForecastCategory;
};

const closedStatuses = new Set<DealStatus>([DealStatus.WON, DealStatus.LOST]);
const isoDatePattern = /^\d{4}-\d{2}-\d{2}$/;
const moneyPattern = /^\d{1,16}(?:\.\d{1,4})?$/;
const currencyPattern = /^[A-Z]{3}$/;
const importFieldNames = new Set([
  'title', 'value', 'currencyCode', 'status', 'expectedCloseAt', 'closedAt', 'ownerId',
  'pipelineStageId', 'leadId', 'companyId', 'contactId', 'forecastCategory',
]);

@Injectable()
export class DealImportService {
  constructor(private readonly prisma: PrismaService) {}

  async createPreview(input: {
    fileName: string;
    fileBuffer: Buffer;
    mapping: DealImportMapping;
    idempotencyKey: string;
    tenantId: string;
    userId: string;
    isRoot: boolean;
    closeDateSourceAttested: boolean;
    closeDateSourceName?: string;
  }) {
    await this.prisma.dealImportBatch.deleteMany({
      where: {
        expiresAt: { lt: new Date() },
        status: { in: [LeadImportBatchStatus.PREVIEW_READY, LeadImportBatchStatus.EXPIRED] },
      },
    });
    if (!input.fileName.trim().toLowerCase().endsWith('.csv')) throw new BadRequestException('Envie um arquivo com extensão .csv.');
    if (!input.fileBuffer.length) throw new BadRequestException('O arquivo CSV está vazio.');
    if (!input.idempotencyKey || input.idempotencyKey.length > 128) throw new BadRequestException('A chave de idempotência é inválida.');
    if (input.closeDateSourceAttested && !input.closeDateSourceName?.trim()) {
      throw new BadRequestException('Informe o sistema de origem que comprova as datas de fechamento.');
    }
    const tenant = await this.prisma.tenant.findUnique({ where: { id: input.tenantId }, select: { id: true, plan: true } });
    if (!tenant || (!input.isRoot && tenant.plan === TenantPlan.ESSENTIAL)) throw new ForbiddenException('Importação de oportunidades não está disponível para este tenant.');
    const user = await this.prisma.user.findFirst({ where: { id: input.userId, tenantId: input.tenantId }, select: { id: true } });
    if (!user && !input.isRoot) throw new ForbiddenException('O usuário não pertence ao tenant selecionado.');

    const fingerprint = JSON.stringify({
      mapping: input.mapping,
      closeDateSourceAttested: input.closeDateSourceAttested,
      closeDateSourceName: input.closeDateSourceAttested ? input.closeDateSourceName?.trim() : null,
    });
    const hash = createHash('sha256').update(input.fileBuffer).update(fingerprint).digest('hex');
    const existing = await this.prisma.dealImportBatch.findUnique({
      where: { tenantId_idempotencyKey: { tenantId: input.tenantId, idempotencyKey: input.idempotencyKey } },
      include: { rows: { orderBy: { lineNumber: 'asc' } } },
    });
    if (existing) {
      if (existing.contentHash !== hash) throw new BadRequestException('Esta chave de idempotência já foi usada com outro arquivo.');
      return this.toPreview(existing);
    }

    const records = this.parseCsv(input.fileBuffer);
    const headers = Object.keys(records[0] ?? {});
    this.validateMapping(input.mapping, headers);
    if (records.length > this.maxRows()) throw new BadRequestException(`O CSV excede o limite configurado de ${this.maxRows()} linhas.`);
    const mappedRows = records.map((sourceValues, index) => {
      const mapped = this.mapRow(sourceValues, input.mapping, input.closeDateSourceAttested);
      return { lineNumber: index + 2, sourceValues, mappedValues: mapped.values, status: mapped.error ? DealImportRowStatus.INVALID : DealImportRowStatus.READY, error: mapped.error, warnings: mapped.warnings };
    });
    await this.validateTenantReferences(mappedRows, input.tenantId);
    const titles = [...new Set(mappedRows.map((row) => String(row.mappedValues.title ?? '')).filter(Boolean))];
    const candidates = titles.length ? await this.prisma.deal.findMany({
      where: { tenantId: input.tenantId, title: { in: titles, mode: 'insensitive' } },
      select: { id: true, title: true, status: true, value: true, currencyCode: true, ownerId: true, pipelineStageId: true, closedAt: true },
      take: 5000,
    }) : [];
    const candidatesByTitle = new Map<string, typeof candidates>();
    for (const candidate of candidates) {
      const key = this.normalize(candidate.title);
      candidatesByTitle.set(key, [...(candidatesByTitle.get(key) ?? []), candidate]);
    }
    const stagedRows = mappedRows.map((row) => ({
      lineNumber: row.lineNumber,
      sourceValues: row.sourceValues as Prisma.InputJsonObject,
      mappedValues: row.mappedValues as Prisma.InputJsonObject,
      status: row.status,
      error: row.error,
      result: {
        warnings: row.warnings,
        candidates: (candidatesByTitle.get(this.normalize(String(row.mappedValues.title ?? ''))) ?? []).map((candidate) => ({
          ...candidate,
          value: candidate.value.toFixed(4),
        })),
      } as unknown as Prisma.InputJsonObject,
    }));
    const expiresAt = new Date(Date.now() + this.stagingTtlHours() * 60 * 60 * 1000);
    try {
      const batch = await this.prisma.dealImportBatch.create({
        data: {
          tenantId: input.tenantId,
          createdById: user?.id ?? input.userId,
          filename: input.fileName.trim(),
          contentHash: hash,
          idempotencyKey: input.idempotencyKey,
          status: LeadImportBatchStatus.PREVIEW_READY,
          fieldMapping: input.mapping as Prisma.InputJsonObject,
          closeDateSourceAttested: input.closeDateSourceAttested,
          closeDateSourceName: input.closeDateSourceAttested ? input.closeDateSourceName!.trim() : null,
          expiresAt,
          rows: { createMany: { data: stagedRows } },
        },
        include: { rows: { orderBy: { lineNumber: 'asc' } } },
      });
      return this.toPreview(batch);
    } catch (error) {
      if ((error as { code?: string })?.code === 'P2002') {
        const raced = await this.prisma.dealImportBatch.findUnique({
          where: { tenantId_idempotencyKey: { tenantId: input.tenantId, idempotencyKey: input.idempotencyKey } },
          include: { rows: { orderBy: { lineNumber: 'asc' } } },
        });
        if (raced?.contentHash === hash) return this.toPreview(raced);
      }
      throw error;
    }
  }

  async confirmImport(input: ConfirmDealImportInput, tenantId: string, actorId: string) {
    const batch = await this.prisma.dealImportBatch.findFirst({
      where: { id: input.batchId, tenantId },
      include: { rows: { orderBy: { lineNumber: 'asc' } } },
    });
    if (!batch) throw new NotFoundException('Lote de importação não encontrado neste tenant.');
    if (batch.status === LeadImportBatchStatus.COMPLETED) {
      const stored = batch.result && typeof batch.result === 'object' && !Array.isArray(batch.result)
        ? batch.result as Prisma.InputJsonObject
        : null;
      if (!stored) return batch.result;
      const result = { ...stored, impact: await this.buildImportImpact(batch.id, tenantId) } as Prisma.InputJsonObject;
      await this.prisma.dealImportBatch.update({ where: { id: batch.id }, data: { result } });
      return result;
    }
    if (batch.expiresAt <= new Date()) {
      await this.prisma.dealImportBatch.update({ where: { id: batch.id }, data: { status: LeadImportBatchStatus.EXPIRED } });
      throw new ConflictException('A prévia expirou. Envie o arquivo novamente para gerar outra prévia.');
    }
    const confirmableStatuses: string[] = [LeadImportBatchStatus.PREVIEW_READY, LeadImportBatchStatus.FAILED, LeadImportBatchStatus.PROCESSING];
    if (!confirmableStatuses.includes(batch.status)) throw new ConflictException('Este lote já foi finalizado e não pode ser confirmado.');
    const decisions = new Map(input.decisions.map((item) => [item.rowId, item]));
    if (decisions.size !== input.decisions.length) throw new BadRequestException('Uma linha foi incluída mais de uma vez nas decisões.');
    const staleProcessingBefore = new Date(Date.now() - 30 * 60 * 1000);
    const pendingRows = batch.rows.filter((row) => row.status === DealImportRowStatus.READY || row.status === DealImportRowStatus.FAILED
      || row.status === DealImportRowStatus.PROCESSING && (!row.processingAt || row.processingAt < staleProcessingBefore));
    const activeProcessingRows = batch.rows.filter((row) => row.status === DealImportRowStatus.PROCESSING && row.processingAt && row.processingAt >= staleProcessingBefore);
    if (activeProcessingRows.length) throw new ConflictException('A importação ainda está sendo processada. Aguarde e atualize o resultado antes de tentar novamente.');
    if (pendingRows.some((row) => !decisions.has(row.id)) || [...decisions.keys()].some((id) => !pendingRows.some((row) => row.id === id))) {
      throw new BadRequestException('Envie exatamente uma decisão para cada linha válida da prévia.');
    }
    const claim = await this.prisma.dealImportBatch.updateMany({
      where: { id: batch.id, tenantId, status: { in: [LeadImportBatchStatus.PREVIEW_READY, LeadImportBatchStatus.FAILED, LeadImportBatchStatus.PROCESSING] } },
      data: { status: LeadImportBatchStatus.PROCESSING, confirmedAt: new Date() },
    });
    if (claim.count !== 1) throw new ConflictException('Este lote já foi confirmado por outra requisição.');

    const outcomes: Array<{ rowId: string; lineNumber: number; decision: string | null; status: string; dealId?: string; error?: string; closeDateState?: string }> = batch.rows
      .filter((row) => row.status === DealImportRowStatus.INVALID)
      .map((row) => ({ rowId: row.id, lineNumber: row.lineNumber, decision: null, status: 'REJECTED', error: row.error ?? 'Linha inválida' }));
    outcomes.push(...batch.rows.filter((row) => row.status === DealImportRowStatus.APPLIED).flatMap((row) => {
      const result = row.result && typeof row.result === 'object' && !Array.isArray(row.result) ? row.result as Record<string, Prisma.JsonValue> : {};
      const outcome = result.outcome;
      return outcome && typeof outcome === 'object' && !Array.isArray(outcome) ? [outcome as unknown as (typeof outcomes)[number]] : [];
    }));
    for (const row of pendingRows) {
      const choice = decisions.get(row.id)!;
      const rowClaim = await this.prisma.dealImportRow.updateMany({
        where: {
          id: row.id, batchId: batch.id,
          OR: [
            { status: { in: [DealImportRowStatus.READY, DealImportRowStatus.FAILED] } },
            { status: DealImportRowStatus.PROCESSING, OR: [{ processingAt: null }, { processingAt: { lt: staleProcessingBefore } }] },
          ],
        },
        data: { status: DealImportRowStatus.PROCESSING, processingAt: new Date(), decision: choice.decision as DealImportDecision, error: null },
      });
      if (rowClaim.count !== 1) throw new ConflictException('Outra requisição está processando esta linha. Atualize a prévia e tente novamente.');
      try {
        const mapped = this.toMappedDeal(row.mappedValues);
        const candidateIds = this.readCandidates(row.result).map((candidate) => candidate.id);
        const closeDateState = this.closeDateState(mapped, batch.closeDateSourceAttested);
        const dealId = await this.applyDecision({
          rowId: row.id,
          lineNumber: row.lineNumber,
          priorResult: row.result,
          batchId: batch.id,
          tenantId,
          actorId,
          mapped,
          decision: choice.decision,
          targetDealId: choice.targetDealId,
          candidateIds,
          closeDateSourceAttested: batch.closeDateSourceAttested,
          closeDateState,
        });
        const outcome = { rowId: row.id, lineNumber: row.lineNumber, decision: choice.decision, status: 'APPLIED', ...(dealId ? { dealId } : {}), closeDateState };
        outcomes.push(outcome);
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Falha ao aplicar a decisão.';
        const priorResult = row.result && typeof row.result === 'object' && !Array.isArray(row.result) ? row.result as Prisma.InputJsonObject : {};
        const failed = await this.prisma.dealImportRow.updateMany({
          where: { id: row.id, batchId: batch.id, status: DealImportRowStatus.PROCESSING },
          data: { status: DealImportRowStatus.FAILED, processingAt: null, decision: choice.decision as DealImportDecision, error: message, result: { ...priorResult, outcome: { rowId: row.id, lineNumber: row.lineNumber, decision: choice.decision, status: 'FAILED', error: message } } as Prisma.InputJsonObject },
        });
        if (failed.count === 1) {
          outcomes.push({ rowId: row.id, lineNumber: row.lineNumber, decision: choice.decision, status: 'FAILED', error: message });
        } else {
          const persisted = await this.prisma.dealImportRow.findFirst({ where: { id: row.id, batchId: batch.id }, select: { status: true, result: true } });
          const stored = persisted?.result && typeof persisted.result === 'object' && !Array.isArray(persisted.result) ? (persisted.result as Record<string, Prisma.JsonValue>).outcome : null;
          if (persisted?.status === DealImportRowStatus.APPLIED && stored && typeof stored === 'object' && !Array.isArray(stored)) {
            outcomes.push(stored as unknown as (typeof outcomes)[number]);
          } else {
            throw new ConflictException('O estado desta linha ficou incerto; atualize a prévia antes de continuar.');
          }
        }
      }
    }
    const result = {
      totalRows: batch.rows.length,
      created: outcomes.filter((row) => row.status === 'APPLIED' && row.decision === 'CREATE').length,
      updated: outcomes.filter((row) => row.status === 'APPLIED' && row.decision === 'UPDATE').length,
      ignored: outcomes.filter((row) => row.status === 'APPLIED' && row.decision === 'IGNORE').length,
      failed: outcomes.filter((row) => row.status === 'FAILED' || row.status === 'REJECTED').length,
      rows: outcomes,
      impact: await this.buildImportImpact(batch.id, tenantId),
    };
    await this.prisma.dealImportBatch.update({ where: { id: batch.id }, data: { status: result.failed ? LeadImportBatchStatus.FAILED : LeadImportBatchStatus.COMPLETED, result: result as Prisma.InputJsonObject, ...(result.failed ? {} : { completedAt: new Date() }) } });
    return result;
  }

  async getImportResult(batchId: string, tenantId: string) {
    const batch = await this.prisma.dealImportBatch.findFirst({
      where: { id: batchId, tenantId },
      select: { id: true, status: true, result: true },
    });
    if (!batch) throw new NotFoundException('Lote de importação não encontrado neste tenant.');
    if (batch.status !== LeadImportBatchStatus.COMPLETED && batch.status !== LeadImportBatchStatus.FAILED) {
      throw new ConflictException('A importação ainda não tem um resultado final.');
    }
    if (!batch.result || typeof batch.result !== 'object' || Array.isArray(batch.result)) {
      throw new ConflictException('O resultado persistido da importação está indisponível.');
    }
    const result = { ...(batch.result as Prisma.InputJsonObject), impact: await this.buildImportImpact(batch.id, tenantId) } as Prisma.InputJsonObject;
    await this.prisma.dealImportBatch.update({ where: { id: batch.id }, data: { result } });
    return result;
  }

  private async buildImportImpact(batchId: string, tenantId: string) {
    const [tenant, rows] = await Promise.all([
      this.prisma.tenant.findUnique({ where: { id: tenantId }, select: { reportingTimezone: true } }),
      this.prisma.dealImportRow.findMany({
        where: { batchId, batch: { tenantId } },
        orderBy: { lineNumber: 'asc' },
        select: {
          lineNumber: true, decision: true, status: true, dealId: true,
          deal: {
            select: {
              id: true, title: true, status: true, value: true, currencyCode: true, ownerId: true,
              expectedCloseAt: true, closedAt: true, closeDateProvenance: true, pipelineStageId: true,
              pipelineStage: { select: { winProbability: true, winProbabilityConfigured: true } },
            },
          },
        },
      }),
    ]);
    const timezone = tenant?.reportingTimezone ?? 'UTC';
    const applied = rows.filter((row) => row.status === DealImportRowStatus.APPLIED && row.deal !== null);
    const dealIds = [...new Set(applied.map((row) => row.dealId).filter((id): id is string => !!id))];
    const outcomeEvents = dealIds.length ? await this.prisma.dealOutcomeEvent.findMany({
      where: { tenantId, dealId: { in: dealIds }, closeDateProvenance: DealCloseDateProvenance.IMPORTED_VERIFIED },
      select: { dealId: true, toStatus: true, outcomeAmount: true, currencyCode: true, occurredAt: true },
      orderBy: [{ occurredAt: 'desc' }, { id: 'desc' }],
    }) : [];
    const latestOutcomeByDeal = new Map<string, (typeof outcomeEvents)[number]>();
    for (const outcome of outcomeEvents) if (!latestOutcomeByDeal.has(outcome.dealId)) latestOutcomeByDeal.set(outcome.dealId, outcome);
    type MutableBucket = { period: string | null; currencyCode: string | null; included: number; excluded: number; includedValue: Prisma.Decimal; weightedValue: Prisma.Decimal };
    const createBuckets = () => new Map<string, MutableBucket>();
    const addBucket = (buckets: Map<string, MutableBucket>, period: string | null, currencyCode: string | null, included: boolean, value?: Prisma.Decimal, weighted?: Prisma.Decimal) => {
      const key = `${period ?? 'ALL'}|${currencyCode ?? 'NO_CURRENCY'}`;
      const bucket = buckets.get(key) ?? { period, currencyCode, included: 0, excluded: 0, includedValue: new Prisma.Decimal(0), weightedValue: new Prisma.Decimal(0) };
      if (included) {
        bucket.included += 1;
        if (value && currencyCode) bucket.includedValue = bucket.includedValue.plus(value);
        if (weighted && currencyCode) bucket.weightedValue = bucket.weightedValue.plus(weighted);
      } else bucket.excluded += 1;
      buckets.set(key, bucket);
    };
    const serializeBuckets = (buckets: Map<string, MutableBucket>) => [...buckets.values()].sort((a, b) => (a.period ?? '').localeCompare(b.period ?? '') || (a.currencyCode ?? '').localeCompare(b.currencyCode ?? '')).map((bucket) => ({
      period: bucket.period, currencyCode: bucket.currencyCode, included: bucket.included, excluded: bucket.excluded, total: bucket.included + bucket.excluded,
      includedValue: bucket.currencyCode ? bucket.includedValue.toFixed(4) : null,
      weightedValue: bucket.currencyCode ? bucket.weightedValue.toFixed(4) : null,
    }));
    const periodOf = (date: Date | null) => {
      if (!date) return null;
      const parts = new Intl.DateTimeFormat('en-US', { timeZone: timezone, year: 'numeric', month: '2-digit' }).formatToParts(date);
      return `${parts.find((part) => part.type === 'year')?.value}-${parts.find((part) => part.type === 'month')?.value}`;
    };

    const forecastBuckets = createBuckets();
    const forecastReasons = new Map<string, number>();
    const closedBuckets = createBuckets();
    const closedReasons = new Map<string, number>();
    const pipelineBuckets = createBuckets();
    const ownerBuckets = createBuckets();
    const incrementReason = (map: Map<string, number>, reason: string) => map.set(reason, (map.get(reason) ?? 0) + 1);
    for (const row of rows) {
      const deal = row.deal;
      if (row.status !== DealImportRowStatus.APPLIED || !deal) continue;
      const value = new Prisma.Decimal(deal.value);
      const period = periodOf(deal.closedAt ?? deal.expectedCloseAt);
      const currency = deal.currencyCode;
      addBucket(pipelineBuckets, null, currency, true, value);
      if (deal.ownerId) addBucket(ownerBuckets, null, currency, true, value);
      else addBucket(ownerBuckets, null, currency, false);

      if (!closedStatuses.has(deal.status)) {
        const reasons: string[] = [];
        if (!deal.expectedCloseAt) reasons.push('MISSING_EXPECTED_CLOSE_DATE');
        if (!currency) reasons.push('MISSING_CURRENCY');
        if (!deal.pipelineStageId) reasons.push('MISSING_STAGE');
        else if (!deal.pipelineStage?.winProbabilityConfigured) reasons.push('UNCONFIGURED_STAGE_PROBABILITY');
        const eligible = reasons.length === 0;
        addBucket(forecastBuckets, periodOf(deal.expectedCloseAt), currency, eligible, value, eligible ? value.mul(deal.pipelineStage!.winProbability) : undefined);
        for (const reason of reasons) incrementReason(forecastReasons, reason);
      } else {
        const event = latestOutcomeByDeal.get(deal.id);
        const dateVerified = deal.closeDateProvenance === DealCloseDateProvenance.IMPORTED_VERIFIED && deal.closedAt !== null;
        const eventMatches = !!event && event.toStatus === deal.status && event.currencyCode === currency;
        const included = dateVerified && eventMatches;
        addBucket(closedBuckets, included ? periodOf(event!.occurredAt) : null, event?.currencyCode ?? currency, included, included ? new Prisma.Decimal(event!.outcomeAmount) : value);
        if (!dateVerified) incrementReason(closedReasons, 'MISSING_UNVERIFIED_CLOSE_DATE');
        else if (!eventMatches) incrementReason(closedReasons, 'OUTCOME_EVENT_MISSING_OR_MISMATCHED');
        if (included && !event?.currencyCode) incrementReason(closedReasons, 'MISSING_CURRENCY_FOR_AMOUNT');
      }
    }
    const decisionExcluded = rows.filter((row) => row.status !== DealImportRowStatus.APPLIED || row.deal === null).length;
    return {
      generatedAt: new Date().toISOString(),
      timezone,
      population: { appliedRecords: applied.length, excludedImportRows: decisionExcluded },
      pipelineByCurrency: serializeBuckets(pipelineBuckets),
      forecast: {
        definition: 'Oportunidades abertas com data prevista, moeda e etapa com probabilidade configurada; agrupadas pelo mês da data prevista e pela moeda.',
        included: [...forecastBuckets.values()].reduce((sum, bucket) => sum + bucket.included, 0),
        excluded: [...forecastBuckets.values()].reduce((sum, bucket) => sum + bucket.excluded, 0),
        total: [...forecastBuckets.values()].reduce((sum, bucket) => sum + bucket.included + bucket.excluded, 0),
        excludedReasons: [...forecastReasons].map(([reason, count]) => ({ reason, count })),
        byPeriodAndCurrency: serializeBuckets(forecastBuckets),
      },
      closedOutcomes: {
        definition: 'Ciclos WON/LOST entram no período somente quando a data de origem está verificada; totais monetários são separados por moeda.',
        included: [...closedBuckets.values()].reduce((sum, bucket) => sum + bucket.included, 0),
        excluded: [...closedBuckets.values()].reduce((sum, bucket) => sum + bucket.excluded, 0),
        total: [...closedBuckets.values()].reduce((sum, bucket) => sum + bucket.included + bucket.excluded, 0),
        excludedReasons: [...closedReasons].map(([reason, count]) => ({ reason, count })),
        byClosePeriodAndCurrency: serializeBuckets(closedBuckets),
      },
      ownerPerformance: { definition: 'Oportunidades com responsável; valores não são convertidos entre moedas.', byCurrency: serializeBuckets(ownerBuckets) },
      note: 'Linhas ignoradas, inválidas ou com falha não entram nos indicadores. O resumo considera a população deste lote; resultados gerais do tenant também incluem registros anteriores.',
    };
  }

  async recordImportedCloseDate(input: RecordImportedCloseDateInput, tenantId: string, actorId: string) {
    const closeDate = this.parseDate(input.closeDate);
    if (!closeDate) throw new BadRequestException('A data de fechamento não é uma data válida.');
    const correction = await this.prisma.$transaction(async (tx) => {
      const current = await tx.deal.findFirst({
        where: { id: input.dealId, tenantId },
        select: { id: true, importBatchId: true, status: true, closeDateProvenance: true, closedAt: true, value: true, currencyCode: true },
      });
      if (!current) throw new NotFoundException('Oportunidade não encontrada neste tenant.');
      if (!closedStatuses.has(current.status)) throw new ConflictException('A data histórica só pode ser registrada para uma oportunidade fechada.');
      const tenant = await tx.tenant.findUnique({ where: { id: tenantId }, select: { reportingTimezone: true } });
      const timezone = tenant?.reportingTimezone ?? 'UTC';
      if (current.closeDateProvenance === DealCloseDateProvenance.IMPORTED_VERIFIED) {
        if (current.closedAt && this.localDateKey(current.closedAt, timezone) === input.closeDate) {
          return { status: 'ALREADY_RECORDED' as const, batchId: current.importBatchId };
        }
        throw new ConflictException('A data de fechamento desta oportunidade já foi verificada.');
      }
      if (current.closeDateProvenance !== DealCloseDateProvenance.IMPORTED_UNVERIFIED) {
        throw new ConflictException('Esta oportunidade não tem uma data histórica importada pendente de verificação.');
      }
      const occurredAt = this.zonedMidnight(closeDate, timezone);
      const changed = await tx.deal.updateMany({
        where: { id: current.id, tenantId, closeDateProvenance: DealCloseDateProvenance.IMPORTED_UNVERIFIED },
        data: { closedAt: occurredAt, closeDateProvenance: DealCloseDateProvenance.IMPORTED_VERIFIED },
      });
      if (changed.count !== 1) throw new ConflictException('Outra solicitação atualizou a data desta oportunidade. Atualize a página e confira o estado.');
      await tx.dealOutcomeEvent.create({
        data: {
          dealId: current.id, tenantId, actorUserId: actorId, fromStatus: null, toStatus: current.status,
          outcomeAmount: current.value, currencyCode: current.currencyCode, occurredAt,
          closeDateProvenance: DealCloseDateProvenance.IMPORTED_VERIFIED,
        },
      });
      return { status: 'RECORDED' as const, closedAt: occurredAt, batchId: current.importBatchId };
    });
    if (correction.batchId) await this.refreshImportImpact(correction.batchId, tenantId, input.dealId);
    return correction;
  }

  private async refreshImportImpact(batchId: string, tenantId: string, dealId: string): Promise<void> {
    const [batch, impact, row] = await Promise.all([
      this.prisma.dealImportBatch.findFirst({ where: { id: batchId, tenantId }, select: { id: true, result: true } }),
      this.buildImportImpact(batchId, tenantId),
      this.prisma.dealImportRow.findFirst({ where: { batchId, dealId, batch: { tenantId } }, select: { id: true } }),
    ]);
    if (!batch?.result || typeof batch.result !== 'object' || Array.isArray(batch.result)) return;
    const result = batch.result as Record<string, Prisma.JsonValue>;
    const rows = Array.isArray(result.rows) ? result.rows.map((item) => {
      if (!item || typeof item !== 'object' || Array.isArray(item) || !row || item.rowId !== row.id) return item;
      return { ...item, closeDateState: 'VERIFIED_SOURCE_DATE' };
    }) : result.rows;
    await this.prisma.dealImportBatch.update({
      where: { id: batch.id },
      data: { result: { ...result, impact, rows } as Prisma.InputJsonObject },
    });
  }

  private async applyDecision(input: {
    rowId: string; lineNumber: number; priorResult: Prisma.JsonValue | null; batchId: string; tenantId: string; actorId: string; mapped: MappedDeal;
    decision: 'CREATE' | 'IGNORE' | 'UPDATE'; targetDealId?: string; candidateIds: string[]; closeDateSourceAttested: boolean; closeDateState: string;
  }): Promise<string | null> {
    const priorResult = input.priorResult && typeof input.priorResult === 'object' && !Array.isArray(input.priorResult)
      ? input.priorResult as Prisma.InputJsonObject : {};
    if (input.decision === 'IGNORE') {
      const outcome = { rowId: input.rowId, lineNumber: input.lineNumber, decision: input.decision, status: 'APPLIED' };
      await this.prisma.dealImportRow.update({
        where: { id: input.rowId },
        data: { status: DealImportRowStatus.APPLIED, processingAt: null, decision: DealImportDecision.IGNORE, result: { ...priorResult, outcome } as Prisma.InputJsonObject },
      });
      return null;
    }
    const isClosed = closedStatuses.has(input.mapped.status);
    const isVerified = isClosed && input.closeDateSourceAttested && input.mapped.closedAt !== null;
    const provenance = !isClosed ? DealCloseDateProvenance.NATIVE
      : isVerified ? DealCloseDateProvenance.IMPORTED_VERIFIED : DealCloseDateProvenance.IMPORTED_UNVERIFIED;
    return this.prisma.$transaction(async (tx) => {
      await this.validateReferencesInTransaction(tx, input.tenantId, input.mapped);
      const tenant = isVerified
        ? await tx.tenant.findUnique({ where: { id: input.tenantId }, select: { reportingTimezone: true } })
        : null;
      const closeAtInstant = isVerified ? this.zonedMidnight(input.mapped.closedAt!, tenant?.reportingTimezone ?? 'UTC') : null;
      let dealId: string;
      let fromStatus: DealStatus | null = null;
      if (input.decision === 'UPDATE') {
        if (!input.targetDealId || !input.candidateIds.includes(input.targetDealId)) throw new BadRequestException('A oportunidade de destino deve ser uma duplicidade encontrada nesta prévia.');
        const target = await tx.deal.findFirst({ where: { id: input.targetDealId, tenantId: input.tenantId }, select: { id: true, status: true, pipelineStageId: true } });
        if (!target) throw new NotFoundException('A oportunidade de destino não pertence a este tenant.');
        if (closedStatuses.has(target.status)) throw new ConflictException('Oportunidades já fechadas não podem ser substituídas por uma importação.');
        fromStatus = target.status;
        const updated = await tx.deal.update({
          where: { id: target.id },
          data: {
            title: input.mapped.title, value: new Prisma.Decimal(input.mapped.value), currencyCode: input.mapped.currencyCode,
            status: input.mapped.status, expectedCloseAt: input.mapped.expectedCloseAt,
            closedAt: closeAtInstant, closeDateProvenance: provenance,
            ownerId: input.mapped.ownerId, pipelineStageId: input.mapped.pipelineStageId,
            leadId: input.mapped.leadId, companyId: input.mapped.companyId, contactId: input.mapped.contactId,
            forecastCategory: input.mapped.forecastCategory, importBatchId: input.batchId,
          }, select: { id: true },
        });
        dealId = updated.id;
        if (target.pipelineStageId !== input.mapped.pipelineStageId && input.mapped.pipelineStageId) {
          await tx.stageMovementHistory.create({ data: { dealId, fromStageId: target.pipelineStageId, toStageId: input.mapped.pipelineStageId, movedByUserId: input.actorId } });
        }
      } else {
        const created = await tx.deal.create({
          data: {
            tenantId: input.tenantId, title: input.mapped.title, value: new Prisma.Decimal(input.mapped.value), currencyCode: input.mapped.currencyCode,
            status: input.mapped.status, expectedCloseAt: input.mapped.expectedCloseAt,
            closedAt: closeAtInstant, closeDateProvenance: provenance,
            ownerId: input.mapped.ownerId, pipelineStageId: input.mapped.pipelineStageId,
            leadId: input.mapped.leadId, companyId: input.mapped.companyId, contactId: input.mapped.contactId,
            forecastCategory: input.mapped.forecastCategory, importBatchId: input.batchId,
          }, select: { id: true },
        });
        dealId = created.id;
        if (input.mapped.pipelineStageId) await tx.stageMovementHistory.create({ data: { dealId, fromStageId: null, toStageId: input.mapped.pipelineStageId, movedByUserId: input.actorId } });
      }
      if (isVerified) {
        await tx.dealOutcomeEvent.create({
          data: {
            dealId, tenantId: input.tenantId, actorUserId: input.actorId, fromStatus,
            toStatus: input.mapped.status, outcomeAmount: new Prisma.Decimal(input.mapped.value),
            currencyCode: input.mapped.currencyCode, occurredAt: closeAtInstant!,
            closeDateProvenance: DealCloseDateProvenance.IMPORTED_VERIFIED,
          },
        });
      }
      const outcome = { rowId: input.rowId, lineNumber: input.lineNumber, decision: input.decision, status: 'APPLIED', dealId, closeDateState: input.closeDateState };
      await tx.dealImportRow.update({
        where: { id: input.rowId },
        data: {
          status: DealImportRowStatus.APPLIED, processingAt: null, decision: input.decision as DealImportDecision,
          dealId, error: null, result: { ...priorResult, outcome } as Prisma.InputJsonObject,
        },
      });
      return dealId;
    });
  }

  private async validateTenantReferences(rows: Array<{ lineNumber: number; mappedValues: Record<string, unknown>; status: DealImportRowStatus; error: string | null }>, tenantId: string): Promise<void> {
    const fields = ['ownerId', 'pipelineStageId', 'leadId', 'companyId', 'contactId'] as const;
    const ids = Object.fromEntries(fields.map((field) => [field, [...new Set(rows.map((row) => row.mappedValues[field]).filter((value): value is string => typeof value === 'string' && value.length > 0))]])) as Record<(typeof fields)[number], string[]>;
    const [users, stages, leads, companies, contacts] = await Promise.all([
      ids.ownerId.length ? this.prisma.user.findMany({ where: { id: { in: ids.ownerId }, tenantId }, select: { id: true } }) : [],
      ids.pipelineStageId.length ? this.prisma.pipelineStage.findMany({ where: { id: { in: ids.pipelineStageId }, pipeline: { tenantId } }, select: { id: true } }) : [],
      ids.leadId.length ? this.prisma.lead.findMany({ where: { id: { in: ids.leadId }, tenantId }, select: { id: true } }) : [],
      ids.companyId.length ? this.prisma.company.findMany({ where: { id: { in: ids.companyId }, tenantId }, select: { id: true } }) : [],
      ids.contactId.length ? this.prisma.contact.findMany({ where: { id: { in: ids.contactId }, tenantId }, select: { id: true } }) : [],
    ]);
    const valid = {
      ownerId: new Set(users.map((item) => item.id)), pipelineStageId: new Set(stages.map((item) => item.id)),
      leadId: new Set(leads.map((item) => item.id)), companyId: new Set(companies.map((item) => item.id)), contactId: new Set(contacts.map((item) => item.id)),
    };
    for (const row of rows) {
      if (row.status === DealImportRowStatus.INVALID) continue;
      for (const field of fields) {
        const id = row.mappedValues[field];
        if (typeof id === 'string' && id && !valid[field].has(id)) {
          row.status = DealImportRowStatus.INVALID;
          row.error = `Linha ${row.lineNumber}: ${field} não pertence a este tenant.`;
          break;
        }
      }
    }
  }

  private async validateReferencesInTransaction(tx: Prisma.TransactionClient, tenantId: string, deal: MappedDeal): Promise<void> {
    const checks = await Promise.all([
      deal.ownerId ? tx.user.count({ where: { id: deal.ownerId, tenantId } }) : 1,
      deal.pipelineStageId ? tx.pipelineStage.count({ where: { id: deal.pipelineStageId, pipeline: { tenantId } } }) : 1,
      deal.leadId ? tx.lead.count({ where: { id: deal.leadId, tenantId } }) : 1,
      deal.companyId ? tx.company.count({ where: { id: deal.companyId, tenantId } }) : 1,
      deal.contactId ? tx.contact.count({ where: { id: deal.contactId, tenantId } }) : 1,
    ]);
    if (checks.some((count) => count !== 1)) throw new ForbiddenException('Uma das referências foi removida ou não pertence a este tenant. Gere uma nova prévia.');
  }

  private validateMapping(mapping: DealImportMapping, headers: string[]): void {
    if (!Object.keys(mapping).length || !Object.values(mapping).includes('title')) throw new BadRequestException('Mapeie uma coluna para o título da oportunidade.');
    if (Object.keys(mapping).some((header) => !headers.includes(header))) throw new BadRequestException('O mapeamento contém uma coluna que não existe no CSV.');
    if (Object.values(mapping).some((field) => !importFieldNames.has(field))) throw new BadRequestException('O mapeamento contém um campo não permitido.');
  }

  private mapRow(source: CsvRow, mapping: DealImportMapping, closeDateSourceAttested: boolean): { values: Record<string, unknown>; error: string | null; warnings: string[] } {
    const values: Record<string, unknown> = {};
    for (const [header, field] of Object.entries(mapping)) values[field] = source[header]?.trim() ?? '';
    const warnings: string[] = [];
    const title = String(values.title ?? '').trim();
    if (title.length < 2) return { values, error: 'O título deve conter ao menos dois caracteres.', warnings };
    const value = String(values.value ?? '0').trim() || '0';
    if (!moneyPattern.test(value)) return { values, error: 'Valor inválido. Use ponto como separador decimal e até quatro casas decimais.', warnings };
    const rawStatus = String(values.status ?? '').trim().toUpperCase() || DealStatus.QUALIFIED;
    if (!Object.values(DealStatus).includes(rawStatus as DealStatus)) return { values, error: 'Status inválido. Use QUALIFIED, PROPOSAL, NEGOTIATION, WON ou LOST.', warnings };
    const currency = String(values.currencyCode ?? '').trim().toUpperCase();
    if (currency && !currencyPattern.test(currency)) return { values, error: 'Moeda inválida. Informe um código ISO 4217 de três letras.', warnings };
    if (currency && typeof (Intl as typeof Intl & { supportedValuesOf?: (key: 'currency') => string[] }).supportedValuesOf === 'function'
      && !(Intl as typeof Intl & { supportedValuesOf: (key: 'currency') => string[] }).supportedValuesOf('currency').includes(currency)) {
      return { values, error: 'A moeda não é um código ISO 4217 reconhecido.', warnings };
    }
    const expectedDate = this.parseDate(values.expectedCloseAt);
    if (values.expectedCloseAt && !expectedDate) return { values, error: 'Data prevista inválida. Use AAAA-MM-DD.', warnings };
    const closeDateValue = this.parseDate(values.closedAt);
    if (values.closedAt && !closeDateValue) return { values, error: 'Data de fechamento inválida. Use AAAA-MM-DD.', warnings };
    const status = rawStatus as DealStatus;
    if (closedStatuses.has(status) && (!closeDateValue || !closeDateSourceAttested)) warnings.push('CLOSED_DATE_UNVERIFIED');
    const categoryValue = String(values.forecastCategory ?? '').trim().toUpperCase() || DealForecastCategory.PIPELINE;
    if (!Object.values(DealForecastCategory).includes(categoryValue as DealForecastCategory)) return { values, error: 'Categoria de previsão inválida.', warnings };
    values.title = title;
    values.value = value;
    values.currencyCode = currency || null;
    values.status = status;
    values.expectedCloseAt = expectedDate?.toISOString().slice(0, 10) ?? null;
    values.closedAt = closeDateValue?.toISOString().slice(0, 10) ?? null;
    values.ownerId = this.optionalString(values.ownerId);
    values.pipelineStageId = this.optionalString(values.pipelineStageId);
    values.leadId = this.optionalString(values.leadId);
    values.companyId = this.optionalString(values.companyId);
    values.contactId = this.optionalString(values.contactId);
    values.forecastCategory = categoryValue;
    return { values, error: null, warnings };
  }

  private toMappedDeal(value: Prisma.JsonValue): MappedDeal {
    const row = value as Record<string, unknown>;
    return {
      title: String(row.title), value: String(row.value ?? '0'), currencyCode: this.optionalString(row.currencyCode),
      status: String(row.status) as DealStatus, expectedCloseAt: row.expectedCloseAt ? new Date(String(row.expectedCloseAt)) : null,
      closedAt: row.closedAt ? new Date(String(row.closedAt)) : null, ownerId: this.optionalString(row.ownerId),
      pipelineStageId: this.optionalString(row.pipelineStageId), leadId: this.optionalString(row.leadId),
      companyId: this.optionalString(row.companyId), contactId: this.optionalString(row.contactId),
      forecastCategory: String(row.forecastCategory ?? DealForecastCategory.PIPELINE) as DealForecastCategory,
    };
  }

  private toPreview(batch: { id: string; status: string; expiresAt: Date; rows: Array<{ id: string; lineNumber: number; sourceValues: Prisma.JsonValue; mappedValues: Prisma.JsonValue; status: string; processingAt?: Date | null; error: string | null; result: Prisma.JsonValue | null }> }) {
    const rows = batch.rows.map((row) => {
      const result = row.result && typeof row.result === 'object' && !Array.isArray(row.result) ? row.result as Record<string, Prisma.JsonValue> : {};
      const stale = !row.processingAt || row.processingAt.getTime() < Date.now() - 30 * 60 * 1000;
      const status = row.status === DealImportRowStatus.FAILED || row.status === DealImportRowStatus.PROCESSING && stale ? DealImportRowStatus.READY : row.status;
      return { id: row.id, lineNumber: row.lineNumber, sourceValues: row.sourceValues, mappedValues: row.mappedValues, status, error: row.error, warnings: result.warnings ?? [], candidates: result.candidates ?? [] };
    });
    return { batchId: batch.id, status: batch.status, totalRows: rows.length, validRows: rows.filter((row) => row.status === DealImportRowStatus.READY).length, invalidRows: rows.filter((row) => row.status === DealImportRowStatus.INVALID).length, expiresAt: batch.expiresAt, rows };
  }

  private parseCsv(buffer: Buffer): CsvRow[] {
    try {
      const delimiter = [',', ';', '\t'].map((candidate) => {
        const header = parse(buffer, { columns: false, to_line: 1, skip_empty_lines: true, trim: true, bom: true, delimiter: candidate }) as string[][];
        return { delimiter: candidate, width: header[0]?.length ?? 0 };
      }).sort((left, right) => right.width - left.width)[0]?.delimiter ?? ',';
      const rows = parse(buffer, { columns: true, skip_empty_lines: true, trim: true, bom: true, delimiter, relax_column_count: false, max_record_size: 100_000 }) as CsvRow[];
      if (!rows.length) throw new BadRequestException('O CSV precisa conter cabeçalho e pelo menos uma linha.');
      return rows;
    } catch (error) {
      if (error instanceof BadRequestException) throw error;
      throw new BadRequestException('Não foi possível interpretar o CSV. Verifique cabeçalho, delimitadores e colunas.');
    }
  }

  private parseDate(value: unknown): Date | null {
    const text = String(value ?? '').trim();
    if (!text) return null;
    if (!isoDatePattern.test(text)) return null;
    const date = new Date(`${text}T00:00:00.000Z`);
    return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === text ? date : null;
  }

  private zonedMidnight(date: Date, timezone: string): Date {
    const year = date.getUTCFullYear();
    const month = date.getUTCMonth() + 1;
    const day = date.getUTCDate();
    const targetWallTime = Date.UTC(year, month - 1, day);
    const formatter = new Intl.DateTimeFormat('en-US', {
      timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
    });
    let candidate = targetWallTime;
    for (let attempt = 0; attempt < 3; attempt += 1) {
      const parts = formatter.formatToParts(new Date(candidate));
      const value = (part: string) => Number(parts.find((entry) => entry.type === part)?.value);
      const representedWallTime = Date.UTC(value('year'), value('month') - 1, value('day'), value('hour'), value('minute'), value('second'));
      const correction = targetWallTime - representedWallTime;
      candidate += correction;
      if (correction === 0) break;
    }
    return new Date(candidate);
  }

  private localDateKey(date: Date, timezone: string): string {
    const parts = new Intl.DateTimeFormat('en-US', { timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(date);
    return `${parts.find((part) => part.type === 'year')?.value}-${parts.find((part) => part.type === 'month')?.value}-${parts.find((part) => part.type === 'day')?.value}`;
  }

  private optionalString(value: unknown): string | null {
    const text = String(value ?? '').trim();
    return text || null;
  }

  private normalize(value: string): string { return value.trim().toLocaleLowerCase('en-US'); }
  private closeDateState(deal: MappedDeal, attested: boolean): string {
    if (!closedStatuses.has(deal.status)) return 'NOT_CLOSED';
    return attested && deal.closedAt ? 'VERIFIED_SOURCE_DATE' : 'MISSING_UNVERIFIED_CLOSE_DATE';
  }
  private readCandidates(value: Prisma.JsonValue | null): Array<{ id: string }> {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return [];
    const candidates = (value as Record<string, Prisma.JsonValue>).candidates;
    return Array.isArray(candidates) ? candidates.flatMap((candidate) => candidate && typeof candidate === 'object' && !Array.isArray(candidate) && typeof (candidate as Record<string, Prisma.JsonValue>).id === 'string' ? [{ id: String((candidate as Record<string, Prisma.JsonValue>).id) }] : []) : [];
  }
  private maxRows(): number {
    const configured = Number(process.env.DEAL_IMPORT_MAX_ROWS);
    return Number.isFinite(configured) && configured > 0 ? Math.min(Math.floor(configured), 100_000) : 10_000;
  }
  private stagingTtlHours(): number {
    const configured = Number(process.env.DEAL_IMPORT_STAGING_TTL_HOURS);
    return Number.isFinite(configured) && configured >= 1 ? Math.min(Math.floor(configured), 72) : 24;
  }
}
