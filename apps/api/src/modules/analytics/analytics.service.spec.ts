import { Test, TestingModule } from '@nestjs/testing';
import { DealCloseDateProvenance, DealStatus, Prisma } from '@prisma/client';
import { AnalyticsService } from './analytics.service';
import { PrismaService } from '../../prisma/prisma.service';
import { ConfigService } from '@nestjs/config';
import * as businessMetrics from '../../metrics/business-metrics';

describe('AnalyticsService', () => {
  let service: AnalyticsService;
  let prisma: any;
  let configService: { get: jest.Mock };
  let retentionTransaction: any;

  beforeEach(async () => {
    retentionTransaction = {
      $queryRaw: jest.fn().mockResolvedValue([]),
      privacyErasureSource: { findFirst: jest.fn().mockResolvedValue(null) },
      forecastSnapshot: {
        create: jest.fn(), count: jest.fn().mockResolvedValueOnce(3).mockResolvedValueOnce(0),
        deleteMany: jest.fn().mockResolvedValue({ count: 3 }),
      },
      auditLog: { create: jest.fn().mockResolvedValue({}) },
    };
    const mockPrisma = {
      deal: { count: jest.fn(), groupBy: jest.fn().mockResolvedValue([]), findMany: jest.fn(), updateMany: jest.fn() },
      dealOutcomeEvent: { groupBy: jest.fn().mockResolvedValue([]), aggregate: jest.fn(), findMany: jest.fn() },
      leadConversionEvent: { findMany: jest.fn() },
      lead: { count: jest.fn(), findMany: jest.fn(), groupBy: jest.fn() },
      pipelineStage: { findMany: jest.fn(), findFirst: jest.fn(), update: jest.fn() },
      tenant: { findUnique: jest.fn(), findUniqueOrThrow: jest.fn(), findMany: jest.fn(), update: jest.fn() },
      user: { findMany: jest.fn(), count: jest.fn() },
      forecastSnapshot: {
        findMany: jest.fn(), count: jest.fn(), deleteMany: jest.fn().mockResolvedValue({ count: 0 }),
      },
      revenueTarget: { findMany: jest.fn() },
      stageMovementHistory: { groupBy: jest.fn() },
      $queryRaw: jest.fn(),
      dealExpectedCloseEvent: {},
      pipeline: { count: jest.fn(), findMany: jest.fn() },
      userGroup: { count: jest.fn(), findMany: jest.fn() },
      $transaction: jest.fn(async (callback: (tx: any) => unknown) => callback(retentionTransaction)),
    };
    configService = { get: jest.fn().mockReturnValue(undefined) };
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AnalyticsService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: ConfigService, useValue: configService },
      ],
    }).compile();
    service = module.get<AnalyticsService>(AnalyticsService);
    prisma = module.get(PrismaService);
  });

  it('does not prune forecast snapshots without an approved retention policy', async () => {
    await expect(service.pruneForecastSnapshots(new Date('2026-10-22T00:00:00.000Z'))).resolves.toBe(0);
    expect(prisma.tenant.findMany).not.toHaveBeenCalled();
    expect(prisma.forecastSnapshot.deleteMany).not.toHaveBeenCalled();
  });

  it('uses the approved forecast snapshot retention period', async () => {
    const policy = new Map<string, string | number>([
      ['FORECAST_SNAPSHOT_RETENTION_DAYS', 120],
      ['FORECAST_SNAPSHOT_RETENTION_POLICY_VERSION', 'snapshot-retention-v1'],
      ['FORECAST_SNAPSHOT_RETENTION_APPROVAL_REFERENCE', 'approval-123'],
    ]);
    configService.get.mockImplementation((key: string) => policy.get(key));
    prisma.tenant.findMany.mockResolvedValue([{ id: 'tenant-1' }]);

    await expect(service.pruneForecastSnapshots(new Date('2026-10-22T00:00:00.000Z'))).resolves.toBe(3);

    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    const transaction = retentionTransaction;
    expect(transaction.privacyErasureSource.findFirst).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({
        sourceKey: 'ForecastSnapshot', status: 'RETENTION_HOLD', request: { is: { tenantId: 'tenant-1' } },
      }),
    }));
    expect(transaction.forecastSnapshot.deleteMany).toHaveBeenCalledWith({
      where: { tenantId: 'tenant-1', capturedAt: { lt: new Date('2026-06-24T00:00:00.000Z') } },
    });
    expect(transaction.auditLog.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        tenantId: 'tenant-1',
        action: 'PRIVACY_FORECAST_SNAPSHOT_RETENTION_PURGED',
        metadata: expect.objectContaining({ beforeCount: 3, deletedCount: 3, afterCount: 0 }),
      }),
    }));
  });

  it('preserves forecast snapshots for a tenant with an active retention hold', async () => {
    const policy = new Map<string, string | number>([
      ['FORECAST_SNAPSHOT_RETENTION_DAYS', 120],
      ['FORECAST_SNAPSHOT_RETENTION_POLICY_VERSION', 'snapshot-retention-v1'],
      ['FORECAST_SNAPSHOT_RETENTION_APPROVAL_REFERENCE', 'approval-123'],
    ]);
    configService.get.mockImplementation((key: string) => policy.get(key));
    prisma.tenant.findMany.mockResolvedValue([{ id: 'tenant-1' }]);
    prisma.$transaction.mockImplementation(async (callback: (tx: any) => unknown) => callback({
      $queryRaw: jest.fn().mockResolvedValue([]),
      privacyErasureSource: { findFirst: jest.fn().mockResolvedValue({ id: 'hold-1' }) },
      forecastSnapshot: { count: jest.fn(), deleteMany: jest.fn() },
      auditLog: { create: jest.fn() },
    }));

    await expect(service.pruneForecastSnapshots(new Date('2026-10-22T00:00:00.000Z'))).resolves.toBe(0);
    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
  });

  it('increments the retention failure metric and propagates count reconciliation failures', async () => {
    const policy = new Map<string, string | number>([
      ['FORECAST_SNAPSHOT_RETENTION_DAYS', 120],
      ['FORECAST_SNAPSHOT_RETENTION_POLICY_VERSION', 'snapshot-retention-v1'],
      ['FORECAST_SNAPSHOT_RETENTION_APPROVAL_REFERENCE', 'approval-123'],
    ]);
    configService.get.mockImplementation((key: string) => policy.get(key));
    prisma.tenant.findMany.mockResolvedValue([{ id: 'tenant-1' }]);
    prisma.$transaction.mockImplementation(async (callback: (tx: any) => unknown) => callback({
      $queryRaw: jest.fn().mockResolvedValue([]),
      privacyErasureSource: { findFirst: jest.fn().mockResolvedValue(null) },
      forecastSnapshot: {
        count: jest.fn().mockResolvedValueOnce(3).mockResolvedValueOnce(0),
        deleteMany: jest.fn().mockResolvedValue({ count: 2 }),
      },
      auditLog: { create: jest.fn() },
    }));
    const metricSpy = jest.spyOn(businessMetrics, 'recordForecastSnapshotRetentionFailure');

    await expect(service.pruneForecastSnapshots(new Date('2026-10-22T00:00:00.000Z')))
      .rejects.toThrow('Forecast snapshot retention count reconciliation failed');

    expect(metricSpy).toHaveBeenCalledTimes(1);
    metricSpy.mockRestore();
  });

  it('uses closed outcome cycles only and returns unavailable when none closed', async () => {
    prisma.deal.count.mockResolvedValue(4);
    prisma.deal.groupBy.mockResolvedValue([
      { currencyCode: 'BRL', _count: { _all: 4 }, _sum: { value: new Prisma.Decimal('40000') }, _avg: { value: new Prisma.Decimal('10000') } },
    ]);
    prisma.dealOutcomeEvent.groupBy
      .mockResolvedValueOnce([
        { toStatus: 'WON', currencyCode: 'BRL', _count: { _all: 2 }, _sum: { outcomeAmount: new Prisma.Decimal('20000') } },
        { toStatus: 'LOST', currencyCode: 'BRL', _count: { _all: 1 }, _sum: { outcomeAmount: new Prisma.Decimal('10000') } },
      ])
      .mockResolvedValueOnce([]);

    const metrics = await service.getDealMetrics('tenant-1');
    expect(metrics.totalDeals).toBe(4);
    expect(metrics.totalValue).toBe('40000.0000');
    expect(metrics.closedCycles).toBe(3);
    expect(metrics.winRate).toBeCloseTo(66.6667, 3);
    expect(metrics.valueWinRateByCurrency[0]).toMatchObject({
      currencyCode: 'BRL', rate: expect.closeTo(66.6667, 3), wonValue: '20000.0000', lostValue: '10000.0000',
    });

    const noCloseMetrics = await service.getDealMetrics('tenant-2');
    expect(noCloseMetrics.winRate).toBeNull();
  });

  it('does not combine values across currencies', async () => {
    prisma.deal.count.mockResolvedValue(2);
    prisma.deal.groupBy.mockResolvedValue([
      { currencyCode: 'BRL', _count: { _all: 1 }, _sum: { value: new Prisma.Decimal('100.25') }, _avg: { value: new Prisma.Decimal('100.25') } },
      { currencyCode: 'USD', _count: { _all: 1 }, _sum: { value: new Prisma.Decimal('50') }, _avg: { value: new Prisma.Decimal('50') } },
    ]);
    prisma.dealOutcomeEvent.groupBy.mockResolvedValue([]);

    const metrics = await service.getDealMetrics('tenant-1');
    expect(metrics.totalValue).toBeNull();
    expect(metrics.currencyCode).toBeNull();
    expect(metrics.totalByCurrency).toEqual([
      { currencyCode: 'BRL', amount: '100.2500', count: 1 },
      { currencyCode: 'USD', amount: '50.0000', count: 1 },
    ]);
  });

  it('returns unavailable conversion ratios for empty populations', async () => {
    prisma.lead.count.mockResolvedValueOnce(0).mockResolvedValueOnce(0);
    prisma.lead.findMany.mockResolvedValue([]);
    prisma.leadConversionEvent.findMany.mockResolvedValue([]);
    const metrics = await service.getConversionMetrics('tenant-1');
    expect(metrics.conversionRate).toBeNull();
    expect(metrics.averageTimeToConversion).toBeNull();
  });

  it('returns tenant-scoped setup readiness including unassigned open opportunities', async () => {
    prisma.tenant.findUniqueOrThrow.mockResolvedValue({ reportingTimezone: 'America/Sao_Paulo', defaultCurrencyCode: null });
    prisma.pipeline.findMany.mockResolvedValue([{ id: 'pipeline-1', name: 'Sales', stages: [] }]);
    prisma.revenueTarget.findMany.mockResolvedValue([]);
    prisma.user.findMany.mockResolvedValue([{ id: 'user-1', name: 'Owner', email: 'owner@example.invalid' }]);
    prisma.userGroup.findMany.mockResolvedValue([]);
    prisma.deal.groupBy.mockResolvedValue([]);
    prisma.deal.count.mockResolvedValue(3);

    const setup = await service.getRevenueSetup('tenant-1');

    expect(setup).toMatchObject({
      reportingTimezone: 'America/Sao_Paulo',
      defaultCurrencyCode: null,
      readiness: { openDealsWithoutOwner: 3 },
      pipelines: [{ id: 'pipeline-1', stages: [] }],
      users: [{ id: 'user-1', name: 'Owner' }],
      targets: [],
    });
    expect(prisma.deal.count).toHaveBeenCalledWith({
      where: { tenantId: 'tenant-1', status: { in: ['QUALIFIED', 'PROPOSAL', 'NEGOTIATION'] }, ownerId: null },
    });
  });

  it('exposes imported closed deals with unverified historical dates as correctable quality records', async () => {
    prisma.deal.count.mockResolvedValue(1);
    prisma.deal.findMany.mockResolvedValue([{
      id: 'deal-1', title: 'Imported historical deal', status: DealStatus.WON,
      closeDateProvenance: DealCloseDateProvenance.IMPORTED_UNVERIFIED,
      expectedCloseAt: null, currencyCode: 'BRL', ownerId: null, pipelineStageId: null,
      pipelineStage: null, tasks: [],
    }]);

    const result = await service.getDataQualityRecords('tenant-1');

    expect(prisma.deal.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ tenantId: 'tenant-1', OR: expect.arrayContaining([expect.objectContaining({ closeDateProvenance: DealCloseDateProvenance.IMPORTED_UNVERIFIED })]) }),
    }));
    expect(result.records).toEqual([expect.objectContaining({ id: 'deal-1', reasons: ['DATA_FECHAMENTO_HISTORICA_NAO_VERIFICADA'] })]);
  });

  it('labels a forecast period with no opportunities as an empty scope', async () => {
    prisma.tenant.findUnique.mockResolvedValue({ reportingTimezone: 'UTC' });
    prisma.deal.groupBy.mockResolvedValue([]);
    prisma.deal.findMany.mockResolvedValue([]);
    prisma.dealOutcomeEvent.groupBy.mockResolvedValue([]);

    const forecast = await service.getForecast('tenant-1', 1);

    expect(forecast).toHaveLength(1);
    expect(forecast[0]).toMatchObject({
      status: 'NO_OPPORTUNITIES',
      currencyCode: null,
      weighted: null,
      excludedCount: 0,
    });
  });

  it('supports a new-tenant analytics onboarding before and after representative imported data', async () => {
    prisma.tenant.findUniqueOrThrow.mockResolvedValue({ reportingTimezone: 'America/Sao_Paulo', defaultCurrencyCode: null });
    prisma.tenant.findUnique.mockResolvedValue({ reportingTimezone: 'America/Sao_Paulo' });
    prisma.pipeline.findMany.mockResolvedValue([]);
    prisma.revenueTarget.findMany.mockResolvedValue([]);
    prisma.user.findMany.mockResolvedValue([]);
    prisma.userGroup.findMany.mockResolvedValue([]);
    prisma.deal.count.mockResolvedValue(0);
    prisma.deal.groupBy.mockResolvedValue([]);
    prisma.deal.findMany.mockResolvedValue([]);
    prisma.dealOutcomeEvent.groupBy.mockResolvedValue([]);
    prisma.forecastSnapshot.findMany.mockResolvedValue([]);

    const firstVisit = await service.getRevenueSetup('tenant-new');
    const emptyForecast = await service.getForecast('tenant-new', 1);
    const emptyAccuracy = await service.getForecastAccuracy('tenant-new');

    expect(firstVisit).toMatchObject({
      reportingTimezone: 'America/Sao_Paulo', defaultCurrencyCode: null,
      readiness: { openDealsWithoutOwner: 0 }, pipelines: [], targets: [],
    });
    expect(emptyForecast[0]).toMatchObject({ status: 'NO_OPPORTUNITIES', weighted: null, currencyCode: null });
    expect(emptyAccuracy).toEqual([]);

    const closeDate = new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), 15, 12));
    prisma.deal.groupBy.mockResolvedValueOnce([]).mockResolvedValueOnce([]);
    prisma.deal.findMany.mockResolvedValue([{
      id: 'imported-deal', title: 'Imported opportunity', expectedCloseAt: closeDate,
      value: new Prisma.Decimal('1000.0000'), currencyCode: 'BRL', forecastCategory: 'COMMIT',
      pipelineStage: { name: 'Qualified', winProbability: new Prisma.Decimal('0.4'), winProbabilityConfigured: true },
    }]);
    const importedForecast = await service.getForecast('tenant-new', 1);

    expect(importedForecast[0]).toMatchObject({
      currencyCode: 'BRL', status: 'READY', pipeline: '1000.0000', weighted: '400.0000', excludedCount: 0,
      contributions: [{ dealId: 'imported-deal', probability: '0.4000', stageName: 'Qualified' }],
    });
    expect(prisma.deal.findMany).toHaveBeenLastCalledWith(expect.objectContaining({ where: expect.objectContaining({ tenantId: 'tenant-new' }) }));
  });

  it('propagates analytics query failures instead of returning zero-valued forecasts', async () => {
    const databaseError = new Error('database unavailable');
    prisma.tenant.findUnique.mockRejectedValue(databaseError);

    await expect(service.getForecast('tenant-1', 1)).rejects.toBe(databaseError);
    expect(prisma.deal.findMany).not.toHaveBeenCalled();
  });

  it('labels opportunities without configured probability as excluded data, not an empty scope', async () => {
    const now = new Date();
    prisma.tenant.findUnique.mockResolvedValue({ reportingTimezone: 'UTC' });
    prisma.deal.groupBy.mockResolvedValue([]);
    prisma.deal.findMany.mockResolvedValueOnce([{
      id: 'deal-no-probability', title: 'Unconfigured opportunity',
      expectedCloseAt: new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 15, 12)),
      value: new Prisma.Decimal('1200'), currencyCode: 'BRL', forecastCategory: 'PIPELINE',
      pipelineStage: { name: 'Qualification', winProbability: new Prisma.Decimal('0.25'), winProbabilityConfigured: false },
    }]);
    prisma.dealOutcomeEvent.groupBy.mockResolvedValue([]);

    const forecast = await service.getForecast('tenant-1', 1);

    expect(forecast[0]).toMatchObject({
      status: 'EXCLUDED_DATA',
      currencyCode: 'BRL',
      weighted: null,
      excludedCount: 1,
      contributions: [{ dealId: 'deal-no-probability', probability: null, stageName: 'Qualification' }],
    });
  });

  it('surfaces open opportunities with no close date as excluded data', async () => {
    prisma.tenant.findUnique.mockResolvedValue({ reportingTimezone: 'UTC' });
    prisma.deal.groupBy
      .mockResolvedValueOnce([{ currencyCode: 'BRL', _count: { _all: 2 } }])
      .mockResolvedValueOnce([]);
    prisma.deal.findMany.mockResolvedValue([]);
    prisma.dealOutcomeEvent.groupBy.mockResolvedValue([]);

    const forecast = await service.getForecast('tenant-1', 1);

    expect(forecast[0]).toMatchObject({
      status: 'EXCLUDED_DATA',
      currencyCode: 'BRL',
      weighted: null,
      missingExpectedCloseCount: 2,
      excludedCount: 0,
    });
  });

  it('returns no historical accuracy samples for a tenant with no forecast snapshots', async () => {
    prisma.forecastSnapshot.findMany.mockResolvedValue([]);

    await expect(service.getForecastAccuracy('tenant-new')).resolves.toEqual([]);
    expect(prisma.$queryRaw).not.toHaveBeenCalled();
  });

  it('builds mature conversion cohorts and sales-cycle percentiles from explicit events', async () => {
    const leadCreatedAt = new Date('2026-01-01T00:00:00.000Z');
    const dealCreatedAt = new Date('2026-01-01T00:00:00.000Z');
    const earlyClosedAt = new Date('2026-01-03T00:00:00.000Z');
    const closedAt = new Date('2026-01-11T00:00:00.000Z');
    const lateClosedAt = new Date('2026-04-21T00:00:00.000Z');
    prisma.tenant.findUnique.mockResolvedValue({ reportingTimezone: 'UTC' });
    prisma.lead.findMany.mockResolvedValue([{ id: 'lead-1', createdAt: leadCreatedAt }]);
    prisma.leadConversionEvent.findMany.mockResolvedValue([{ leadId: 'lead-1', convertedAt: closedAt }]);
    prisma.dealOutcomeEvent.findMany.mockResolvedValue([
      { dealId: 'deal-2', fromStatus: 'QUALIFIED', toStatus: 'WON', occurredAt: earlyClosedAt },
      { dealId: 'deal-1', fromStatus: 'QUALIFIED', toStatus: 'WON', occurredAt: closedAt },
      { dealId: 'deal-3', fromStatus: 'QUALIFIED', toStatus: 'WON', occurredAt: lateClosedAt },
    ]);
    prisma.deal.findMany.mockResolvedValue([
      { id: 'deal-1', createdAt: dealCreatedAt },
      { id: 'deal-2', createdAt: dealCreatedAt },
      { id: 'deal-3', createdAt: dealCreatedAt },
    ]);
    prisma.deal.count.mockResolvedValue(1);

    const metrics = await service.getCohortMetrics('tenant-1');
    expect(metrics.conversionCohorts[0]).toMatchObject({
      cohortMonth: '2026-01', leadCount: 1, convertedWithin30Days: 1, maturity: 'MATURE', conversionRate30Days: 100,
    });
    expect(metrics.salesCycle).toMatchObject({ cycleCount: 3, medianDays: 10, percentile90Days: 110, immatureOpenDeals: 1 });
  });

  it('captures weekly snapshot inputs idempotently and preserves the probability contribution', async () => {
    prisma.tenant.findMany.mockResolvedValue([{ id: 'tenant-1', defaultCurrencyCode: 'BRL', reportingTimezone: 'America/Sao_Paulo' }]);
    prisma.deal.groupBy.mockResolvedValue([{ currencyCode: 'BRL', _count: { _all: 1 } }]);
    prisma.deal.findMany.mockResolvedValue([{
      id: 'deal-1', title: 'Opportunity', ownerId: 'user-1', pipelineStageId: 'stage-1',
      status: 'QUALIFIED', expectedCloseAt: new Date('2026-11-20T12:00:00.000Z'),
      value: new Prisma.Decimal('1000.25'), currencyCode: 'BRL', forecastCategory: 'COMMIT',
      pipelineStage: { pipelineId: 'pipeline-1', winProbability: new Prisma.Decimal('0.6500'), winProbabilityConfigured: true },
    }]);
    prisma.dealOutcomeEvent.aggregate.mockResolvedValue({ _sum: { outcomeAmount: new Prisma.Decimal(0) }, _count: { _all: 1 } });
    const createSnapshot = jest.fn().mockResolvedValue({ id: 'snapshot-1' });
    prisma.$transaction.mockImplementation(async (callback: (tx: any) => unknown) => callback({
      forecastSnapshot: { create: createSnapshot },
    }));

    const result = await service.captureForecastSnapshots(new Date('2026-10-06T00:00:00.000Z'));
    expect(result).toEqual({ created: 3, alreadyCaptured: 0 });
    const input = createSnapshot.mock.calls[0][0].data;
    expect(input.weightedValue.toFixed(4)).toBe('650.1625');
    expect(input.entries.create[0]).toMatchObject({ dealId: 'deal-1', currencyCode: 'BRL', forecastCategory: 'COMMIT' });

    createSnapshot.mockRejectedValue(new Prisma.PrismaClientKnownRequestError('duplicate', { code: 'P2002', clientVersion: 'test' }));
    const retry = await service.captureForecastSnapshots(new Date('2026-10-06T00:00:00.000Z'));
    expect(retry).toEqual({ created: 0, alreadyCaptured: 3 });
  });

  it('reports WAPE, signed bias, coverage, and a naive baseline after minimum history', async () => {
    prisma.forecastSnapshot.findMany.mockResolvedValue(Array.from({ length: 4 }, (_, index) => ({
      id: `snapshot-${index}`, horizonDays: 30, currencyCode: 'BRL',
      capturedAt: new Date(Date.UTC(2026, index, 1) - 30 * 86_400_000),
      periodStart: new Date(Date.UTC(2026, index, 1)),
      periodEnd: new Date(Date.UTC(2026, index + 1, 1)),
      weightedValue: new Prisma.Decimal('100'),
      baselineValue: new Prisma.Decimal('120'),
      inputCoverage: new Prisma.Decimal('0.8000'),
    })));
    prisma.$queryRaw.mockResolvedValue(Array.from({ length: 4 }, (_, index) => ({
      currencyCode: 'BRL', monthKey: `2026-${String(index + 1).padStart(2, '0')}`, amount: new Prisma.Decimal('80'),
    })));

    const [metrics] = await service.getForecastAccuracy('tenant-1');
    expect(metrics).toMatchObject({
      horizonDays: 30,
      currencyCode: 'BRL',
      sampleCount: 4,
      coverage: 0.8,
      actualRevenueTotal: '320.0000',
      wape: 25,
      bias: 25,
      baselineWape: 50,
      status: 'READY',
    });
  });

  it('withholds accuracy metrics below four comparable periods and excludes post-period snapshots', async () => {
    const validSnapshots = Array.from({ length: 3 }, (_, index) => {
      const periodStart = new Date(Date.UTC(2026, index, 1));
      return {
        id: `valid-${index}`, horizonDays: 30, currencyCode: 'BRL',
        capturedAt: new Date(periodStart.getTime() - 30 * 86_400_000),
        periodStart,
        periodEnd: new Date(Date.UTC(2026, index + 1, 1)),
        weightedValue: new Prisma.Decimal('100'),
        baselineValue: new Prisma.Decimal('120'),
        inputCoverage: new Prisma.Decimal('0.8000'),
      };
    });
    const postPeriodStart = new Date('2026-04-01T00:00:00.000Z');
    const excludedSnapshot = {
      id: 'captured-after-start', horizonDays: 30, currencyCode: 'BRL',
      capturedAt: new Date('2026-04-02T00:00:00.000Z'),
      periodStart: postPeriodStart,
      periodEnd: new Date('2026-05-01T00:00:00.000Z'),
      weightedValue: new Prisma.Decimal('100'),
      baselineValue: new Prisma.Decimal('120'),
      inputCoverage: new Prisma.Decimal('0.8000'),
    };
    prisma.forecastSnapshot.findMany.mockResolvedValue([...validSnapshots, excludedSnapshot]);
    prisma.$queryRaw.mockResolvedValue(Array.from({ length: 3 }, (_, index) => ({
      currencyCode: 'BRL', monthKey: `2026-${String(index + 1).padStart(2, '0')}`,
      amount: new Prisma.Decimal('80'),
    })));

    const [metrics] = await service.getForecastAccuracy('tenant-1');

    expect(metrics).toMatchObject({
      horizonDays: 30,
      currencyCode: 'BRL',
      sampleCount: 3,
      wape: null,
      bias: null,
      baselineWape: null,
      status: 'INSUFFICIENT_HISTORY',
    });
    expect(metrics.coverage).toBeCloseTo(0.8, 12);
  });

  it('scores one snapshot per target month and marks duplicate-only or zero-actual history unavailable', async () => {
    const periodStart = new Date('2026-01-01T00:00:00.000Z');
    const periodEnd = new Date('2026-02-01T00:00:00.000Z');
    prisma.forecastSnapshot.findMany.mockResolvedValue([
      { id: 'early', capturedAt: new Date('2025-12-02T00:00:00.000Z'), periodStart, periodEnd, horizonDays: 30, currencyCode: 'BRL', weightedValue: new Prisma.Decimal(20), baselineValue: new Prisma.Decimal(15), inputCoverage: new Prisma.Decimal('0.5') },
      { id: 'near', capturedAt: new Date('2025-12-10T00:00:00.000Z'), periodStart, periodEnd, horizonDays: 30, currencyCode: 'BRL', weightedValue: new Prisma.Decimal(30), baselineValue: new Prisma.Decimal(15), inputCoverage: new Prisma.Decimal('0.9') },
    ]);
    prisma.$queryRaw.mockResolvedValue([]);

    const [metrics] = await service.getForecastAccuracy('tenant-1');
    expect(metrics).toMatchObject({ sampleCount: 1, coverage: 0.5, wape: null, bias: null, baselineWape: null, status: 'ZERO_ACTUALS' });
  });

  it('explains forecast changes only against a prior snapshot for the same period and currency', async () => {
    const periodStart = new Date('2026-02-01T03:00:00.000Z');
    const periodEnd = new Date('2026-03-01T03:00:00.000Z');
    const capturedAt = new Date('2026-10-05T03:00:00.000Z');
    prisma.forecastSnapshot.findMany.mockResolvedValue([
      {
        id: 'current', capturedAt: new Date('2026-10-12T03:00:00.000Z'), periodStart, periodEnd,
        horizonDays: 30, currencyCode: 'BRL', totalOpenValue: new Prisma.Decimal(250), weightedValue: new Prisma.Decimal(125),
        baselineValue: new Prisma.Decimal(90), inputCoverage: new Prisma.Decimal('0.8'),
        entries: [
          { dealId: 'same', dealTitle: 'Retained deal', amount: new Prisma.Decimal(200), stageProbability: new Prisma.Decimal('0.5'), weightedAmount: new Prisma.Decimal(100), forecastCategory: 'COMMIT', expectedCloseAt: new Date('2026-11-10T00:00:00.000Z') },
          { dealId: 'new', dealTitle: 'New deal', amount: new Prisma.Decimal(50), stageProbability: new Prisma.Decimal('0.5'), weightedAmount: new Prisma.Decimal(25), forecastCategory: 'PIPELINE', expectedCloseAt: new Date('2026-11-20T00:00:00.000Z') },
        ],
      },
      {
        id: 'previous', capturedAt, periodStart, periodEnd,
        horizonDays: 30, currencyCode: 'BRL', totalOpenValue: new Prisma.Decimal(200), weightedValue: new Prisma.Decimal(100),
        baselineValue: new Prisma.Decimal(90), inputCoverage: new Prisma.Decimal('0.7'),
        entries: [
          { dealId: 'same', dealTitle: 'Retained deal', amount: new Prisma.Decimal(200), stageProbability: new Prisma.Decimal('0.5'), weightedAmount: new Prisma.Decimal(100), forecastCategory: 'BEST_CASE', expectedCloseAt: new Date('2026-11-10T00:00:00.000Z') },
        ],
      },
    ]);
    prisma.$queryRaw.mockResolvedValue([{ currencyCode: 'BRL', monthKey: '2026-02', amount: new Prisma.Decimal('80') }]);

    const [snapshot] = await service.getForecastHistory('tenant-1', 2);
    expect(snapshot.movements).toEqual(expect.arrayContaining([
      expect.objectContaining({ dealId: 'new', change: 'ADDED', weightedDelta: '25.0000' }),
      expect.objectContaining({ dealId: 'same', change: 'CATEGORY_CHANGED', weightedDelta: '0.0000' }),
    ]));
    expect(snapshot.actualValue).toBe('80.0000');
  });

  it('keeps coverage unavailable without a target and reports aging, slippage, and next-activity gaps', async () => {
    prisma.tenant.findUnique.mockResolvedValue({ reportingTimezone: 'UTC' });
    prisma.deal.count.mockResolvedValue(10);
    prisma.deal.groupBy.mockResolvedValue([
      { currencyCode: 'BRL', _sum: { value: new Prisma.Decimal('500') } },
    ]);
    prisma.revenueTarget.findMany.mockResolvedValue([]);
    prisma.stageMovementHistory.groupBy.mockResolvedValue([
      { fromStageId: null, toStageId: 'stage-1', _count: { _all: 10 } },
      { fromStageId: 'stage-1', toStageId: 'stage-2', _count: { _all: 5 } },
    ]);
    prisma.$queryRaw
      .mockResolvedValueOnce([
        { stageId: 'stage-1', stage: 'Qualification', stageOrder: 1, thresholdDays: 10, dealCount: 10, averageAgeDays: 12.5, overdueDeals: 4 },
        { stageId: 'stage-2', stage: 'Proposal', stageOrder: 2, thresholdDays: 20, dealCount: 5, averageAgeDays: 3, overdueDeals: 0 },
      ])
      .mockResolvedValueOnce([{ movedLater: 3, totalMoved: 4, averageDaysSlipped: 8 }])
      .mockResolvedValueOnce([{ scope: 'TENANT', scopeId: null, currencyCode: 'BRL', amount: new Prisma.Decimal('500') }]);

    const metrics = await service.getOperationalMetrics('tenant-1');
    expect(metrics.pipelineCoverage[0]).toMatchObject({ scope: 'TENANT', currencyCode: 'BRL', eligibleValue: '500.0000', targetValue: null, coverageRatio: null, status: 'NO_TARGET' });
    expect(metrics.stagePerformance[0]).toMatchObject({ entries: 10, forwardTransitions: 5, conversionRate: 50, overdueDeals: 4 });
    expect(metrics.closeDateSlippage).toEqual({ movedLater: 3, totalMoved: 4, averageDaysSlipped: 8 });
    expect(metrics.missingNextActivity).toMatchObject({ openDeals: 10, missingCount: 10, missingRate: 100 });
  });

  it('validates tenant timezones and resolves legacy currency only through an explicit action', async () => {
    await expect(service.updateRevenueSettings('tenant-1', { reportingTimezone: 'Not/A_Timezone' })).rejects.toThrow();
    expect(prisma.tenant.update).not.toHaveBeenCalled();
    prisma.tenant.update.mockResolvedValue({ reportingTimezone: 'UTC', defaultCurrencyCode: 'USD' });
    await service.updateRevenueSettings('tenant-1', { reportingTimezone: 'UTC', defaultCurrencyCode: 'usd' });
    expect(prisma.tenant.update).toHaveBeenCalledWith(expect.objectContaining({ data: { reportingTimezone: 'UTC', defaultCurrencyCode: 'USD' } }));

    prisma.deal.updateMany.mockResolvedValue({ count: 7 });
    await expect(service.resolveLegacyDealCurrency('tenant-1', 'brl')).resolves.toEqual({ resolved: 7, currencyCode: 'BRL' });
    expect(prisma.deal.updateMany).toHaveBeenCalledWith({
      where: { tenantId: 'tenant-1', currencyCode: null },
      data: { currencyCode: 'BRL' },
    });
  });

  it('closes the previous scoped target version before creating a replacement', async () => {
    const updateMany = jest.fn().mockResolvedValue({ count: 1 });
    const create = jest.fn().mockResolvedValue({ id: 'target-new' });
    prisma.userGroup.count.mockResolvedValue(1);
    prisma.$transaction.mockImplementation(async (callback: (tx: any) => unknown) => callback({ revenueTarget: { updateMany, create } }));
    const start = new Date('2026-11-01T00:00:00.000Z');
    const end = new Date('2026-12-01T00:00:00.000Z');

    await service.upsertRevenueTarget('tenant-1', {
      scope: 'TEAM', groupId: 'group-1', periodStart: start, periodEnd: end, amount: '25000.1250', currencyCode: 'BRL',
    }, 'user-1');

    expect(updateMany).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({ tenantId: 'tenant-1', scope: 'TEAM', groupId: 'group-1', effectiveTo: null }), data: { effectiveTo: expect.any(Date) } }));
    expect(create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ tenantId: 'tenant-1', amount: new Prisma.Decimal('25000.1250'), createdByUserId: 'user-1' }) }));
  });
});
