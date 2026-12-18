import 'dotenv/config';
import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { ConfigService } from '@nestjs/config';
import { DealCloseDateProvenance, DealForecastCategory, DealStatus, Prisma, PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { AnalyticsService } from '../src/modules/analytics/analytics.service';
import { PrismaService } from '../src/prisma/prisma.service';

const timezone = 'America/Sao_Paulo';
const datasetSize = 80;

function monthParts(now: Date): { year: number; month: number } {
  const parts = new Intl.DateTimeFormat('en-US', { timeZone: timezone, year: 'numeric', month: 'numeric' }).formatToParts(now);
  return {
    year: Number(parts.find((part) => part.type === 'year')?.value),
    month: Number(parts.find((part) => part.type === 'month')?.value),
  };
}

function latencySummary(samples: number[]): { p50Ms: number; p95Ms: number; maxMs: number } {
  const sorted = [...samples].sort((a, b) => a - b);
  const percentile = (fraction: number) => sorted[Math.min(sorted.length - 1, Math.ceil(sorted.length * fraction) - 1)];
  return {
    p50Ms: Number(percentile(0.5).toFixed(2)),
    p95Ms: Number(percentile(0.95).toFixed(2)),
    maxMs: Number(sorted.at(-1)!.toFixed(2)),
  };
}

async function main(): Promise<void> {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error('DATABASE_URL must target a dedicated local acceptance database.');
  const databaseUrl = new URL(connectionString);
  const databaseName = databaseUrl.pathname.replace(/^\//, '');
  if (!['localhost', '127.0.0.1'].includes(databaseUrl.hostname) || !databaseName.includes('analytics_acceptance')) {
    throw new Error('Refusing to run: use localhost and a disposable database whose name contains analytics_acceptance.');
  }

  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });
  const analytics = new AnalyticsService(prisma as unknown as PrismaService, new ConfigService({}));
  const marker = randomUUID().replace(/-/g, '').slice(0, 16);
  let tenantId: string | undefined;

  try {
    const tenant = await prisma.tenant.create({
      data: { name: 'Synthetic analytics acceptance', slug: `analytics-acceptance-${marker}`, reportingTimezone: timezone, defaultCurrencyCode: 'BRL' },
      select: { id: true },
    });
    tenantId = tenant.id;
    const user = await prisma.user.create({
      data: { email: `analytics-acceptance-${marker}@example.invalid`, name: 'Synthetic owner', role: 'ADMIN', tenantId },
      select: { id: true },
    });
    const pipeline = await prisma.pipeline.create({ data: { tenantId, name: 'Imported pipeline', isDefault: true } });
    const configuredStage = await prisma.pipelineStage.create({
      data: { pipelineId: pipeline.id, name: 'Qualified', order: 1, winProbability: new Prisma.Decimal('0.4000'), winProbabilityConfigured: true },
    });
    const unconfiguredStage = await prisma.pipelineStage.create({
      data: { pipelineId: pipeline.id, name: 'Needs probability', order: 2, winProbability: new Prisma.Decimal('0.2500'), winProbabilityConfigured: false },
    });
    const importBatch = await prisma.dealImportBatch.create({
      data: {
        tenantId,
        createdById: user.id,
        filename: 'synthetic-onboarding.csv',
        contentHash: createHash('sha256').update(marker).digest('hex'),
        idempotencyKey: `analytics-acceptance-${marker}`,
        status: 'COMPLETED',
        fieldMapping: { title: 'name', value: 'amount', currencyCode: 'currency', expectedCloseAt: 'close_date' },
        closeDateSourceAttested: true,
        closeDateSourceName: 'synthetic fixture',
        expiresAt: new Date(Date.now() + 86_400_000),
        completedAt: new Date(),
      },
      select: { id: true },
    });

    const { year, month } = monthParts(new Date());
    const expectedCloseAt = new Date(Date.UTC(year, month - 1, 15));
    const now = new Date();
    const dealRows = [
      ...Array.from({ length: datasetSize }, (_, index) => ({
        title: `BRL imported ${index + 1}`,
        value: new Prisma.Decimal(1000 + index),
        currencyCode: 'BRL',
        pipelineStageId: configuredStage.id,
        expectedCloseAt,
      })),
      ...Array.from({ length: 30 }, (_, index) => ({
        title: `USD imported ${index + 1}`,
        value: new Prisma.Decimal(500 + index),
        currencyCode: 'USD',
        pipelineStageId: configuredStage.id,
        expectedCloseAt,
      })),
      ...Array.from({ length: 4 }, (_, index) => ({
        title: `BRL missing probability ${index + 1}`,
        value: new Prisma.Decimal(200),
        currencyCode: 'BRL',
        pipelineStageId: unconfiguredStage.id,
        expectedCloseAt,
      })),
      {
        title: 'BRL missing close date', value: new Prisma.Decimal(250), currencyCode: 'BRL',
        pipelineStageId: configuredStage.id, expectedCloseAt: null,
      },
    ];
    await prisma.deal.createMany({
      data: dealRows.map((deal) => ({
        ...deal,
        tenantId,
        ownerId: user.id,
        status: DealStatus.QUALIFIED,
        forecastCategory: DealForecastCategory.COMMIT,
        importBatchId: importBatch.id,
        closeDateProvenance: DealCloseDateProvenance.IMPORTED_VERIFIED,
      })),
    });
    const wonDeal = await prisma.deal.create({
      data: {
        title: 'BRL imported closed outcome', value: new Prisma.Decimal(500), currencyCode: 'BRL',
        status: DealStatus.WON, closedAt: now, tenantId, ownerId: user.id,
        pipelineStageId: configuredStage.id, importBatchId: importBatch.id,
        closeDateProvenance: DealCloseDateProvenance.IMPORTED_VERIFIED,
      },
      select: { id: true },
    });
    await prisma.dealOutcomeEvent.create({
      data: {
        dealId: wonDeal.id, tenantId, actorUserId: user.id, fromStatus: DealStatus.QUALIFIED,
        toStatus: DealStatus.WON, outcomeAmount: new Prisma.Decimal(500), currencyCode: 'BRL',
        closeDateProvenance: DealCloseDateProvenance.IMPORTED_VERIFIED, occurredAt: now,
      },
    });

    const setup = await analytics.getRevenueSetup(tenantId);
    const dealMetrics = await analytics.getDealMetrics(tenantId);
    const forecast = await analytics.getForecast(tenantId, 1);
    const accuracy = await analytics.getForecastAccuracy(tenantId);
    const brlForecast = forecast.find((item) => item.currencyCode === 'BRL');
    const usdForecast = forecast.find((item) => item.currencyCode === 'USD');
    assert.equal(setup.defaultCurrencyCode, 'BRL');
    assert.equal(setup.pipelines[0]?.stages.find((stage) => stage.name === 'Qualified')?.winProbabilityConfigured, true);
    assert.equal(dealMetrics.totalDeals, datasetSize + 36);
    assert.equal(dealMetrics.closedCycles, 1);
    assert.equal(dealMetrics.wonDeals, 1);
    assert.equal(dealMetrics.lostDeals, 0);
    assert.equal(dealMetrics.totalByCurrency.find((item) => item.currencyCode === 'BRL')?.amount, '84710.0000');
    assert.equal(dealMetrics.totalByCurrency.find((item) => item.currencyCode === 'USD')?.amount, '15435.0000');
    assert.equal(brlForecast?.status, 'PARTIAL_DATA');
    assert.equal(brlForecast?.weighted, '33264.0000');
    assert.equal(brlForecast?.actual, '500.0000');
    assert.equal(brlForecast?.excludedCount, 4);
    assert.equal(brlForecast?.missingExpectedCloseCount, 1);
    assert.equal(usdForecast?.status, 'READY');
    assert.equal(usdForecast?.weighted, '6174.0000');
    assert.deepEqual(accuracy, []);

    const dealMetricLatencies: number[] = [];
    const forecastLatencies: number[] = [];
    for (let iteration = 0; iteration < 25; iteration += 1) {
      const dealStart = performance.now();
      await analytics.getDealMetrics(tenantId);
      dealMetricLatencies.push(performance.now() - dealStart);
      const forecastStart = performance.now();
      await analytics.getForecast(tenantId, 1);
      forecastLatencies.push(performance.now() - forecastStart);
    }

    console.log(JSON.stringify({
      status: 'PASS',
      dataset: { importedOpenDeals: dealRows.length, importedWonDeals: 1, currencies: ['BRL', 'USD'], missingProbability: 4, missingCloseDate: 1 },
      reconciled: {
        totalDeals: dealMetrics.totalDeals,
        brlTotal: dealMetrics.totalByCurrency.find((item) => item.currencyCode === 'BRL')?.amount,
        usdTotal: dealMetrics.totalByCurrency.find((item) => item.currencyCode === 'USD')?.amount,
        brlWeighted: brlForecast?.weighted,
        brlActual: brlForecast?.actual,
        brlStatus: brlForecast?.status,
        brlExcluded: brlForecast?.excludedCount,
        brlMissingCloseDate: brlForecast?.missingExpectedCloseCount,
        usdWeighted: usdForecast?.weighted,
        usdStatus: usdForecast?.status,
        accuracySamples: accuracy.length,
      },
      latency: { getDealMetrics: latencySummary(dealMetricLatencies), getForecast: latencySummary(forecastLatencies), iterations: 25 },
      limitations: 'Local isolated PostgreSQL; synthetic small dataset; no browser, staging, provider, or production performance claim.',
    }));
  } finally {
    if (tenantId) {
      await prisma.forecastSnapshot.deleteMany({ where: { tenantId } });
      await prisma.dealOutcomeEvent.deleteMany({ where: { tenantId } });
      await prisma.deal.deleteMany({ where: { tenantId } });
      await prisma.dealImportBatch.deleteMany({ where: { tenantId } });
      await prisma.pipeline.deleteMany({ where: { tenantId } });
      await prisma.user.deleteMany({ where: { tenantId } });
      await prisma.tenant.deleteMany({ where: { id: tenantId } });
    }
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : 'Analytics onboarding acceptance failed.');
  process.exitCode = 1;
});
