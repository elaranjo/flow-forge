import { createHash } from 'node:crypto';
import { DealCloseDateProvenance, DealImportRowStatus, DealStatus, LeadImportBatchStatus, LeadImportRowStatus, Prisma } from '@prisma/client';
import { ConfigService } from '@nestjs/config';
import { AnalyticsService } from '../analytics/analytics.service';
import { DealImportService } from './deal-import.service';

describe('DealImportService historical close dates', () => {
  const tenantId = 'tenant-1';
  const actorId = 'user-1';
  let service: DealImportService;
  let prisma: any;
  let tx: any;
  let batch: any;

  beforeEach(() => {
    tx = {
      tenant: { findUnique: jest.fn().mockResolvedValue({ reportingTimezone: 'America/Sao_Paulo' }) },
      user: { count: jest.fn().mockResolvedValue(1) },
      pipelineStage: { count: jest.fn().mockResolvedValue(1) },
      lead: { count: jest.fn().mockResolvedValue(1) },
      company: { count: jest.fn().mockResolvedValue(1) },
      contact: { count: jest.fn().mockResolvedValue(1) },
      deal: {
        create: jest.fn().mockResolvedValue({ id: 'deal-1' }),
        update: jest.fn().mockResolvedValue({ id: 'deal-1' }),
        findFirst: jest.fn().mockResolvedValue({
          id: 'deal-1', importBatchId: null, status: DealStatus.WON, closeDateProvenance: DealCloseDateProvenance.IMPORTED_UNVERIFIED,
          closedAt: null, value: '125.5000', currencyCode: 'BRL',
        }),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
      dealOutcomeEvent: { create: jest.fn().mockResolvedValue({}) },
      forecastSnapshot: { create: jest.fn().mockResolvedValue({}) },
      stageMovementHistory: { create: jest.fn().mockResolvedValue({}) },
      dealImportRow: { update: jest.fn().mockResolvedValue({}) },
    };
    batch = {
      id: 'batch-1', tenantId, status: LeadImportBatchStatus.PREVIEW_READY,
      expiresAt: new Date(Date.now() + 60_000), closeDateSourceAttested: false,
      rows: [{
        id: 'row-1', lineNumber: 2, status: LeadImportRowStatus.READY, error: null,
        result: { candidates: [] },
        mappedValues: {
          title: 'Historical opportunity', value: '125.5000', currencyCode: 'BRL', status: DealStatus.WON,
          expectedCloseAt: null, closedAt: null, ownerId: null, pipelineStageId: null,
          leadId: null, companyId: null, contactId: null, forecastCategory: 'PIPELINE',
        },
      }],
    };
    prisma = {
      tenant: { findUnique: jest.fn().mockResolvedValue({ reportingTimezone: 'America/Sao_Paulo' }) },
      dealImportBatch: {
        deleteMany: jest.fn().mockResolvedValue({ count: 0 }),
        findFirst: jest.fn().mockResolvedValue(batch),
        findUnique: jest.fn().mockResolvedValue(batch),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
        update: jest.fn().mockResolvedValue({}),
      },
      dealImportRow: { update: jest.fn().mockResolvedValue({}), updateMany: jest.fn().mockResolvedValue({ count: 1 }), findFirst: jest.fn().mockResolvedValue(null), findMany: jest.fn().mockResolvedValue([]) },
      dealOutcomeEvent: { findMany: jest.fn().mockResolvedValue([]) },
      $transaction: jest.fn(async (callback: (client: unknown) => Promise<unknown>) => callback(tx)),
    };
    service = new DealImportService(prisma);
  });

  it('expires only pending deal import previews before accepting another batch', async () => {
    await expect(service.createPreview({
      fileName: 'invalid.txt',
      fileBuffer: Buffer.from('Title\nA'),
      mapping: {},
      idempotencyKey: 'cleanup-test',
      tenantId,
      userId: actorId,
      isRoot: false,
      closeDateSourceAttested: false,
    })).rejects.toThrow('Envie um arquivo com extensão .csv.');

    expect(prisma.dealImportBatch.deleteMany).toHaveBeenCalledWith({
      where: {
        expiresAt: { lt: expect.any(Date) },
        status: { in: [LeadImportBatchStatus.PREVIEW_READY, LeadImportBatchStatus.EXPIRED] },
      },
    });
  });

  it('does not manufacture a close date or outcome event when source date is missing', async () => {
    prisma.dealImportRow.findMany.mockResolvedValue([{
      lineNumber: 2, decision: 'CREATE', status: DealImportRowStatus.APPLIED, dealId: 'deal-1',
      deal: {
        id: 'deal-1', title: 'Historical opportunity', status: DealStatus.WON, value: '125.5000', currencyCode: 'BRL',
        ownerId: null, expectedCloseAt: null, closedAt: null,
        closeDateProvenance: DealCloseDateProvenance.IMPORTED_UNVERIFIED, pipelineStageId: null, pipelineStage: null,
      },
    }]);
    const result = await service.confirmImport({ batchId: batch.id, decisions: [{ rowId: 'row-1', decision: 'CREATE' }] }, tenantId, actorId);

    expect(tx.deal.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        status: DealStatus.WON,
        closedAt: null,
        closeDateProvenance: DealCloseDateProvenance.IMPORTED_UNVERIFIED,
      }),
    }));
    expect(tx.dealOutcomeEvent.create).not.toHaveBeenCalled();
    expect(tx.forecastSnapshot.create).not.toHaveBeenCalled();
    expect(result).toMatchObject({ rows: [{ closeDateState: 'MISSING_UNVERIFIED_CLOSE_DATE' }] });
    expect(result).toMatchObject({ impact: { closedOutcomes: { included: 0, excluded: 1, excludedReasons: [{ reason: 'MISSING_UNVERIFIED_CLOSE_DATE', count: 1 }] } } });
  });

  it('records an attested source close date at local midnight and labels its outcome provenance', async () => {
    batch.closeDateSourceAttested = true;
    batch.rows[0].mappedValues.closedAt = '2024-01-15';
    prisma.dealImportRow.findMany.mockResolvedValue([{
      lineNumber: 2, decision: 'CREATE', status: LeadImportRowStatus.APPLIED, dealId: 'deal-1',
      deal: {
        id: 'deal-1', title: 'Historical opportunity', status: DealStatus.WON, value: '125.5000', currencyCode: 'BRL',
        ownerId: null, expectedCloseAt: null, closedAt: new Date('2024-01-15T03:00:00.000Z'),
        closeDateProvenance: DealCloseDateProvenance.IMPORTED_VERIFIED, pipelineStageId: null, pipelineStage: null,
      },
    }]);
    prisma.dealOutcomeEvent.findMany.mockResolvedValue([{
      dealId: 'deal-1', toStatus: DealStatus.WON, outcomeAmount: '125.5000', currencyCode: 'BRL', occurredAt: new Date('2024-01-15T03:00:00.000Z'),
    }]);

    const result = await service.confirmImport({ batchId: batch.id, decisions: [{ rowId: 'row-1', decision: 'CREATE' }] }, tenantId, actorId);

    expect(tx.deal.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        closedAt: new Date('2024-01-15T03:00:00.000Z'),
        closeDateProvenance: DealCloseDateProvenance.IMPORTED_VERIFIED,
      }),
    }));
    expect(tx.dealOutcomeEvent.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        occurredAt: new Date('2024-01-15T03:00:00.000Z'),
        closeDateProvenance: DealCloseDateProvenance.IMPORTED_VERIFIED,
      }),
    }));
    expect(result).toMatchObject({ impact: { closedOutcomes: { included: 1, byClosePeriodAndCurrency: [{ currencyCode: 'BRL', includedValue: '125.5000' }] } } });
  });

  it('records a verified correction once for a closed imported opportunity', async () => {
    const result = await service.recordImportedCloseDate({ dealId: 'deal-1', closeDate: '2024-01-15' }, tenantId, actorId);

    expect(tx.deal.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ id: 'deal-1', tenantId, closeDateProvenance: DealCloseDateProvenance.IMPORTED_UNVERIFIED }),
      data: expect.objectContaining({ closeDateProvenance: DealCloseDateProvenance.IMPORTED_VERIFIED }),
    }));
    expect(tx.dealOutcomeEvent.create).toHaveBeenCalledTimes(1);
    expect(tx.forecastSnapshot.create).not.toHaveBeenCalled();
    expect(result).toMatchObject({ status: 'RECORDED', closedAt: new Date('2024-01-15T03:00:00.000Z') });
  });

  it('refreshes the saved batch impact after correcting an imported close date', async () => {
    tx.deal.findFirst.mockResolvedValue({
      id: 'deal-1', importBatchId: 'batch-1', status: DealStatus.WON,
      closeDateProvenance: DealCloseDateProvenance.IMPORTED_UNVERIFIED, closedAt: null,
      value: '125.5000', currencyCode: 'BRL',
    });
    const batchResult = { rows: [{ rowId: 'row-1', closeDateState: 'MISSING_UNVERIFIED_CLOSE_DATE' }] };
    prisma.dealImportBatch.findFirst.mockResolvedValue({ id: 'batch-1', result: batchResult });
    prisma.dealImportRow.findFirst.mockResolvedValue({ id: 'row-1' });
    prisma.dealImportRow.findMany.mockResolvedValue([{
      lineNumber: 2, decision: 'CREATE', status: DealImportRowStatus.APPLIED, dealId: 'deal-1',
      deal: {
        id: 'deal-1', title: 'Historical opportunity', status: DealStatus.WON, value: '125.5000', currencyCode: 'BRL',
        ownerId: null, expectedCloseAt: null, closedAt: new Date('2024-01-15T03:00:00.000Z'),
        closeDateProvenance: DealCloseDateProvenance.IMPORTED_VERIFIED, pipelineStageId: null, pipelineStage: null,
      },
    }]);
    prisma.dealOutcomeEvent.findMany.mockResolvedValue([{
      dealId: 'deal-1', toStatus: DealStatus.WON, outcomeAmount: '125.5000', currencyCode: 'BRL', occurredAt: new Date('2024-01-15T03:00:00.000Z'),
    }]);

    await service.recordImportedCloseDate({ dealId: 'deal-1', closeDate: '2024-01-15' }, tenantId, actorId);

    expect(prisma.dealImportBatch.update).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 'batch-1' },
      data: { result: expect.objectContaining({
        rows: [{ rowId: 'row-1', closeDateState: 'VERIFIED_SOURCE_DATE' }],
        impact: expect.objectContaining({ closedOutcomes: expect.objectContaining({ included: 1 }) }),
      }) },
    }));
  });

  it('returns a tenant-scoped refreshed result for a completed batch', async () => {
    batch.status = LeadImportBatchStatus.COMPLETED;
    batch.result = { rows: [], impact: { generatedAt: 'stale' } };
    prisma.dealImportBatch.findFirst.mockResolvedValue({ id: batch.id, status: batch.status, result: batch.result });
    prisma.dealImportRow.findMany.mockResolvedValue([]);

    const result = await service.getImportResult(batch.id, tenantId);

    expect(prisma.dealImportBatch.findFirst).toHaveBeenCalledWith(expect.objectContaining({ where: { id: batch.id, tenantId } }));
    expect(result).toMatchObject({ impact: { population: { appliedRecords: 0 } } });
    expect(prisma.dealImportBatch.update).toHaveBeenCalledWith(expect.objectContaining({ where: { id: batch.id } }));
  });

  it('reconciles import denominators, reasons, periods, currencies, and verified outcomes to tenant records', async () => {
    const brlDate = new Date('2024-02-01T01:00:00.000Z');
    const usdDate = new Date('2024-02-15T15:00:00.000Z');
    const closedAt = new Date('2024-03-15T15:00:00.000Z');
    prisma.dealImportRow.findMany.mockResolvedValue([
      { lineNumber: 2, decision: 'CREATE', status: DealImportRowStatus.APPLIED, dealId: 'deal-brl', deal: {
        id: 'deal-brl', title: 'BRL forecast', status: DealStatus.QUALIFIED, value: '100.0000', currencyCode: 'BRL', ownerId: 'owner-1',
        expectedCloseAt: brlDate, closedAt: null, closeDateProvenance: DealCloseDateProvenance.NATIVE, pipelineStageId: 'stage-1',
        pipelineStage: { winProbability: '0.5', winProbabilityConfigured: true },
      } },
      { lineNumber: 3, decision: 'CREATE', status: DealImportRowStatus.APPLIED, dealId: 'deal-usd', deal: {
        id: 'deal-usd', title: 'USD forecast', status: DealStatus.QUALIFIED, value: '250.0000', currencyCode: 'USD', ownerId: null,
        expectedCloseAt: usdDate, closedAt: null, closeDateProvenance: DealCloseDateProvenance.NATIVE, pipelineStageId: 'stage-2',
        pipelineStage: { winProbability: '0', winProbabilityConfigured: false },
      } },
      { lineNumber: 4, decision: 'CREATE', status: DealImportRowStatus.APPLIED, dealId: 'deal-closed', deal: {
        id: 'deal-closed', title: 'EUR closed', status: DealStatus.WON, value: '300.0000', currencyCode: 'EUR', ownerId: 'owner-2',
        expectedCloseAt: null, closedAt, closeDateProvenance: DealCloseDateProvenance.IMPORTED_VERIFIED, pipelineStageId: null, pipelineStage: null,
      } },
    ]);
    prisma.dealOutcomeEvent.findMany.mockResolvedValue([{
      dealId: 'deal-closed', toStatus: DealStatus.WON, outcomeAmount: '300.0000', currencyCode: 'EUR', occurredAt: closedAt,
    }]);

    const result = await service.confirmImport({ batchId: batch.id, decisions: [{ rowId: 'row-1', decision: 'CREATE' }] }, tenantId, actorId);

    expect(prisma.dealImportRow.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { batchId: batch.id, batch: { tenantId } } }));
    expect(prisma.dealOutcomeEvent.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { tenantId, dealId: { in: ['deal-brl', 'deal-usd', 'deal-closed'] }, closeDateProvenance: DealCloseDateProvenance.IMPORTED_VERIFIED } }));
    expect(result).toMatchObject({ impact: {
      timezone: 'America/Sao_Paulo',
      forecast: {
        included: 1, excluded: 1, total: 2,
        excludedReasons: [{ reason: 'UNCONFIGURED_STAGE_PROBABILITY', count: 1 }],
        byPeriodAndCurrency: [
          // 01:00 UTC on Feb 1 is still Jan 31 in America/Sao_Paulo.
          { period: '2024-01', currencyCode: 'BRL', included: 1, excluded: 0, total: 1, includedValue: '100.0000', weightedValue: '50.0000' },
          { period: '2024-02', currencyCode: 'USD', included: 0, excluded: 1, total: 1, includedValue: '0.0000', weightedValue: '0.0000' },
        ],
      },
      closedOutcomes: { included: 1, excluded: 0, total: 1, byClosePeriodAndCurrency: [
        { period: '2024-03', currencyCode: 'EUR', included: 1, excluded: 0, total: 1, includedValue: '300.0000' },
      ] },
    } });

    const analyticsPrisma: any = {
      tenant: { findUnique: jest.fn().mockResolvedValue({ reportingTimezone: 'America/Sao_Paulo' }) },
      deal: {
        count: jest.fn().mockResolvedValue(3),
        groupBy: jest.fn().mockResolvedValue([
          { currencyCode: 'BRL', _count: { _all: 1 }, _sum: { value: new Prisma.Decimal('100.0000') }, _avg: { value: new Prisma.Decimal('100.0000') } },
          { currencyCode: 'USD', _count: { _all: 1 }, _sum: { value: new Prisma.Decimal('250.0000') }, _avg: { value: new Prisma.Decimal('250.0000') } },
          { currencyCode: 'EUR', _count: { _all: 1 }, _sum: { value: new Prisma.Decimal('300.0000') }, _avg: { value: new Prisma.Decimal('300.0000') } },
        ]),
      },
      dealOutcomeEvent: {
        groupBy: jest.fn().mockResolvedValue([{
          toStatus: DealStatus.WON, currencyCode: 'EUR', _count: { _all: 1 }, _sum: { outcomeAmount: new Prisma.Decimal('300.0000') },
        }]),
      },
    };
    const metrics = await new AnalyticsService(
      analyticsPrisma,
      { get: jest.fn().mockReturnValue(undefined) } as unknown as ConfigService,
    ).getDealMetrics(tenantId);
    const impact = (result as any)?.impact;
    expect(metrics.closedCycles).toBe(impact.closedOutcomes.included);
    expect(metrics.wonValueByCurrency).toContainEqual({ currencyCode: 'EUR', amount: '300.0000', count: 1 });
    expect(metrics.totalByCurrency).toContainEqual({ currencyCode: 'BRL', amount: '100.0000', count: 1 });
    expect(metrics.totalByCurrency).toContainEqual({ currencyCode: 'USD', amount: '250.0000', count: 1 });
  });

  it('retries a failed row without repeating rows already recorded as applied', async () => {
    tx.deal.create.mockRejectedValueOnce(new Error('temporary database error'));
    const decision = { batchId: batch.id, decisions: [{ rowId: 'row-1', decision: 'CREATE' as const }] };
    const first = await service.confirmImport(decision, tenantId, actorId);
    expect(first).toMatchObject({ created: 0, failed: 1 });

    batch.status = LeadImportBatchStatus.FAILED;
    batch.rows[0].status = DealImportRowStatus.FAILED;
    const second = await service.confirmImport(decision, tenantId, actorId);
    expect(second).toMatchObject({ created: 1, failed: 0 });
    expect(tx.deal.create).toHaveBeenCalledTimes(2);

    batch.status = LeadImportBatchStatus.COMPLETED;
    batch.result = second;
    await service.confirmImport(decision, tenantId, actorId);
    expect(tx.deal.create).toHaveBeenCalledTimes(2);
  });
});

describe('DealImportService CSV preview', () => {
  it('returns the existing tenant-scoped preview for an identical idempotency key and rejects changed content', async () => {
    const fileBuffer = Buffer.from('Title,Status\nAcme renewal,QUALIFIED');
    const mapping = { Title: 'title', Status: 'status' } as const;
    const fingerprint = JSON.stringify({ mapping, closeDateSourceAttested: false, closeDateSourceName: null });
    const contentHash = createHash('sha256').update(fileBuffer).update(fingerprint).digest('hex');
    const existingBatch = {
      id: 'batch-existing', tenantId: 'tenant-1', idempotencyKey: 'same-import', contentHash,
      status: LeadImportBatchStatus.PREVIEW_READY, expiresAt: new Date(Date.now() + 60_000),
      rows: [{ id: 'row-existing', lineNumber: 2, status: DealImportRowStatus.READY, error: null, mappedValues: { title: 'Acme renewal' }, result: { warnings: [], candidates: [] } }],
    };
    const prisma: any = {
      dealImportBatch: {
        deleteMany: jest.fn().mockResolvedValue({ count: 0 }),
        findUnique: jest.fn().mockResolvedValue(existingBatch),
        create: jest.fn(),
      },
      tenant: { findUnique: jest.fn().mockResolvedValue({ id: 'tenant-1', plan: 'PRO' }) },
      user: { findFirst: jest.fn().mockResolvedValue({ id: 'user-1' }) },
    };
    const service = new DealImportService(prisma);
    const input = {
      fileName: 'opportunities.csv', fileBuffer, mapping, idempotencyKey: 'same-import',
      tenantId: 'tenant-1', userId: 'user-1', isRoot: false, closeDateSourceAttested: false,
    };

    await expect(service.createPreview(input)).resolves.toMatchObject({ batchId: 'batch-existing' });
    await expect(service.createPreview({ ...input, fileBuffer: Buffer.from('Title,Status\nDifferent deal,QUALIFIED') }))
      .rejects.toMatchObject({ status: 400 });
    expect(prisma.dealImportBatch.create).not.toHaveBeenCalled();
  });

  it('does not confirm a batch owned by another tenant', async () => {
    const prisma: any = {
      dealImportBatch: { findFirst: jest.fn().mockResolvedValue(null) },
    };
    const service = new DealImportService(prisma);

    await expect(service.confirmImport({ batchId: 'foreign-batch', decisions: [] }, 'tenant-1', 'user-1'))
      .rejects.toMatchObject({ status: 404 });
    expect(prisma.dealImportBatch.findFirst).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 'foreign-batch', tenantId: 'tenant-1' },
    }));
  });

  it('detects semicolon delimited files and keeps an unverified close date out of mapped JSON', async () => {
    const prisma: any = {
      dealImportBatch: {
        deleteMany: jest.fn().mockResolvedValue({ count: 0 }),
        findUnique: jest.fn().mockResolvedValue(null),
        create: jest.fn(async ({ data }: any) => ({
          id: 'batch-1', status: data.status, expiresAt: data.expiresAt,
          rows: data.rows.createMany.data.map((row: any, index: number) => ({ ...row, id: `row-${index + 1}` })),
        })),
      },
      tenant: { findUnique: jest.fn().mockResolvedValue({ id: 'tenant-1', plan: 'PRO' }) },
      user: { findFirst: jest.fn().mockResolvedValue({ id: 'user-1' }), findMany: jest.fn().mockResolvedValue([]) },
      deal: { findMany: jest.fn().mockResolvedValue([]) },
      pipelineStage: { findMany: jest.fn().mockResolvedValue([]) },
      lead: { findMany: jest.fn().mockResolvedValue([]) },
      company: { findMany: jest.fn().mockResolvedValue([]) },
      contact: { findMany: jest.fn().mockResolvedValue([]) },
    };
    const service = new DealImportService(prisma);

    const preview = await service.createPreview({
      fileName: 'opportunities.csv', fileBuffer: Buffer.from('Title;Value;Status\nWon deal;250.50;WON'),
      mapping: { Title: 'title', Value: 'value', Status: 'status' }, idempotencyKey: 'import-1',
      tenantId: 'tenant-1', userId: 'user-1', isRoot: false, closeDateSourceAttested: false,
    });

    expect(preview).toMatchObject({ batchId: 'batch-1', validRows: 1, invalidRows: 0 });
    expect(preview.rows[0]).toMatchObject({
      status: DealImportRowStatus.READY,
      mappedValues: { title: 'Won deal', value: '250.50', status: DealStatus.WON, closedAt: null },
      warnings: ['CLOSED_DATE_UNVERIFIED'],
    });
    expect(prisma.dealImportBatch.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ closeDateSourceAttested: false, closeDateSourceName: null }),
    }));
  });
});
