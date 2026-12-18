import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { recordForecastSnapshotRetentionFailure } from '../../metrics/business-metrics';
import { DealCloseDateProvenance, DealStatus, Prisma } from '@prisma/client';
import type { RevenueTargetScope } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';

export interface CurrencyAmount {
  currencyCode: string | null;
  amount: string | null;
  count: number;
}

export interface PipelineStats {
  stage: string;
  stageId: string | null;
  currencyCode: string | null;
  count: number;
  totalValue: string | null;
  averageValue: string | null;
}

export interface ConversionMetrics {
  totalLeads: number;
  convertedLeads: number;
  conversionRate: number | null;
  averageTimeToConversion: number | null;
}

export interface DealMetrics {
  totalDeals: number;
  totalValue: string | null;
  averageValue: string | null;
  currencyCode: string | null;
  totalByCurrency: CurrencyAmount[];
  wonDeals: number;
  lostDeals: number;
  closedCycles: number;
  winRate: number | null;
  valueWinRateByCurrency: Array<{ currencyCode: string | null; rate: number | null; wonValue: string | null; lostValue: string | null }>;
  wonValueByCurrency: CurrencyAmount[];
  winRateDefinition: {
    version: 'revenue-v1';
    formula: string;
    population: string;
    periodStart: Date | null;
    periodEnd: Date | null;
    timezone: string;
    currencyBasis: string;
    lastUpdatedAt: Date;
    filters: RevenueMetricFilters;
  };
}

export interface RevenueMetricFilters {
  ownerId?: string;
  pipelineId?: string;
  currencyCode?: string;
  closePeriodStart?: string;
  closePeriodEnd?: string;
  freshnessDays?: number;
  completeness?: 'ALL' | 'COMPLETE' | 'INCOMPLETE';
  cohortStart?: string;
  cohortEnd?: string;
}

export interface OwnerPerformance {
  ownerId: string;
  ownerName: string;
  dealsCount: number;
  dealsValue: string | null;
  currencyCode: string | null;
  dealsValueByCurrency: CurrencyAmount[];
  leadsCount: number;
  conversionRate: number | null;
}

export interface ForecastHistoryRecord {
  id: string;
  capturedAt: Date;
  timezone: string;
  periodStart: Date;
  periodEnd: Date;
  horizonDays: number;
  currencyCode: string;
  totalOpenValue: string;
  weightedValue: string;
  baselineValue: string | null;
  inputCoverage: number;
  missingExpectedCloseCount: number;
  missingStageProbabilityCount: number;
  actualValue: string | null;
  movements: Array<{ dealId: string; title: string; change: string; weightedDelta: string | null }>;
  entries: Array<{ dealId: string; title: string; amount: string; stageProbability: string | null; weightedAmount: string | null; category: string; expectedCloseAt: Date | null }>;
}

export interface CohortMetrics {
  definition: { timezone: string; cohortStart: Date | null; cohortEnd: Date | null; observationWindowDays: 30; lastUpdatedAt: Date };
  conversionCohorts: Array<{
    cohortMonth: string;
    leadCount: number;
    convertedWithin30Days: number;
    conversionRate30Days: number | null;
    maturity: 'MATURE' | 'IMMATURE';
  }>;
  salesCycle: {
    cycleCount: number;
    medianDays: number | null;
    percentile90Days: number | null;
    immatureOpenDeals: number;
  };
}

export interface OperationalMetrics {
  periodStart: Date;
  periodEnd: Date;
  timezone: string;
  pipelineCoverage: Array<{ scope: RevenueTargetScope; scopeId: string | null; currencyCode: string; eligibleValue: string; targetValue: string | null; coverageRatio: number | null; status: 'READY' | 'NO_TARGET' }>;
  stagePerformance: Array<{ stageId: string; stage: string; entries: number; forwardTransitions: number; conversionRate: number | null; averageAgeDays: number | null; overdueDeals: number; agingThresholdDays: number | null }>;
  closeDateSlippage: { movedLater: number; totalMoved: number; averageDaysSlipped: number | null };
  missingNextActivity: { openDeals: number; missingCount: number; missingRate: number | null };
  dataQuality: { openDeals: number; missingExpectedCloseDate: number; missingCurrency: number; missingStage: number; missingStageProbability: number };
}

export interface RevenueTargetInput {
  scope: RevenueTargetScope;
  pipelineId?: string;
  ownerId?: string;
  groupId?: string;
  periodStart: Date;
  periodEnd: Date;
  amount: string;
  currencyCode: string;
}

const OPEN_STATUSES: DealStatus[] = [DealStatus.QUALIFIED, DealStatus.PROPOSAL, DealStatus.NEGOTIATION];
const CLOSED_STATUSES = new Set<DealStatus>([DealStatus.WON, DealStatus.LOST]);
const money = (amount: Prisma.Decimal | number | null | undefined): string | null =>
  amount === null || amount === undefined ? null : new Prisma.Decimal(amount).toFixed(4);

function localDateParts(date: Date, timezone: string): { year: number; month: number; day: number } {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: timezone,
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
  }).formatToParts(date);
  return {
    year: Number(parts.find((part) => part.type === 'year')?.value),
    month: Number(parts.find((part) => part.type === 'month')?.value),
    day: Number(parts.find((part) => part.type === 'day')?.value),
  };
}

function zonedMidnight(year: number, month: number, day: number, timezone: string): Date {
  const localAsUtc = Date.UTC(year, month - 1, day);
  const represented = localDateParts(new Date(localAsUtc), timezone);
  const representedAsUtc = Date.UTC(represented.year, represented.month - 1, represented.day);
  const dateOffset = representedAsUtc - localAsUtc;
  return new Date(localAsUtc - dateOffset);
}

function dateOnlyBoundary(value: string | undefined, timezone: string, includeNextDay = false): Date | undefined {
  if (!value) return undefined;
  const [year, month, day] = value.split('-').map(Number);
  if (![year, month, day].every(Number.isInteger)) throw new Error('Metric dates must use YYYY-MM-DD format.');
  const requested = new Date(Date.UTC(year, month - 1, day));
  if (requested.getUTCFullYear() !== year || requested.getUTCMonth() !== month - 1 || requested.getUTCDate() !== day) {
    throw new Error('Metric dates must be valid calendar dates.');
  }
  const date = includeNextDay ? new Date(Date.UTC(year, month - 1, day + 1)) : null;
  return zonedMidnight(date?.getUTCFullYear() ?? year, (date?.getUTCMonth() ?? month - 1) + 1, date?.getUTCDate() ?? day, timezone);
}

@Injectable()
export class AnalyticsService {
  private readonly logger = new Logger(AnalyticsService.name);
  private pruningForecastSnapshots = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
  ) {}

  async pruneForecastSnapshots(now = new Date()): Promise<number> {
    if (this.pruningForecastSnapshots) return 0;
    this.pruningForecastSnapshots = true;

    try {
      const rawRetentionDays = this.configService.get<string | number>('FORECAST_SNAPSHOT_RETENTION_DAYS');
      const retentionDays = Number(rawRetentionDays);
      const policyVersion = this.configService.get<string>('FORECAST_SNAPSHOT_RETENTION_POLICY_VERSION')?.trim();
      const approvalReference = this.configService.get<string>('FORECAST_SNAPSHOT_RETENTION_APPROVAL_REFERENCE')?.trim();
      if (!Number.isInteger(retentionDays) || retentionDays < 1 || retentionDays > 3650 || !policyVersion || !approvalReference) {
        this.logger.warn('Forecast snapshot pruning skipped: no approved, versioned retention policy is configured');
        return 0;
      }

      const cutoff = new Date(now);
      cutoff.setUTCDate(cutoff.getUTCDate() - retentionDays);
      const tenants = await this.prisma.tenant.findMany({ select: { id: true } });
      let totalDeleted = 0;

      for (const tenant of tenants) {
        const deleted = await this.prisma.$transaction(async (transaction) => {
          await transaction.$queryRaw(Prisma.sql`
            SELECT pg_advisory_xact_lock(hashtext(${tenant.id}), hashtext(${`flowforge-retention:ForecastSnapshot`}))
          `);

          const activeHold = await transaction.privacyErasureSource.findFirst({
            where: {
              sourceKey: 'ForecastSnapshot',
              status: 'RETENTION_HOLD',
              request: { is: { tenantId: tenant.id } },
            },
            select: { id: true },
          });
          if (activeHold) {
            this.logger.warn('Forecast snapshot pruning skipped for a tenant with an active retention hold');
            return 0;
          }

          const eligibleWhere: Prisma.ForecastSnapshotWhereInput = {
            tenantId: tenant.id,
            capturedAt: { lt: cutoff },
          };
          const beforeCount = await transaction.forecastSnapshot.count({ where: eligibleWhere });
          if (beforeCount === 0) return 0;

          const result = await transaction.forecastSnapshot.deleteMany({ where: eligibleWhere });
          const afterCount = await transaction.forecastSnapshot.count({ where: eligibleWhere });
          if (afterCount !== beforeCount - result.count) {
            throw new Error('Forecast snapshot retention count reconciliation failed');
          }

          if (result.count > 0) {
            await transaction.auditLog.create({
              data: {
                tenantId: tenant.id,
                action: 'PRIVACY_FORECAST_SNAPSHOT_RETENTION_PURGED',
                entityType: 'ForecastSnapshot',
                severity: 'WARNING',
                metadata: {
                  policyVersion,
                  approvalReference,
                  retentionDays,
                  cutoff: cutoff.toISOString(),
                  beforeCount,
                  deletedCount: result.count,
                  afterCount,
                } as Prisma.InputJsonValue,
                gdprRelevant: true,
              },
            });
          }
          return result.count;
        }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
        totalDeleted += deleted;
      }

      if (totalDeleted > 0) this.logger.log(`Pruned ${totalDeleted} forecast snapshots under policy ${policyVersion}`);
      return totalDeleted;
    } catch (error: unknown) {
      recordForecastSnapshotRetentionFailure();
      const message = error instanceof Error ? error.message : 'Unknown error';
      this.logger.error(`Forecast snapshot pruning failed: ${message}`);
      throw error;
    } finally {
      this.pruningForecastSnapshots = false;
    }
  }

  private async getWonActualsByLocalMonth(
    tenantId: string,
    timezone: string,
    periodStart: Date,
    periodEnd: Date,
  ): Promise<Map<string, Prisma.Decimal>> {
    const rows = await this.prisma.$queryRaw<Array<{ currencyCode: string | null; monthKey: string; amount: Prisma.Decimal }>>`
      SELECT "currency_code" AS "currencyCode",
        TO_CHAR("occurredAt" AT TIME ZONE ${timezone}, 'YYYY-MM') AS "monthKey",
        SUM("outcome_amount")::numeric(20, 4) AS "amount"
      FROM "DealOutcomeEvent"
      WHERE "tenantId" = ${tenantId}
        AND "toStatus" = 'WON'
        AND "occurredAt" >= ${periodStart}
        AND "occurredAt" < ${periodEnd}
      GROUP BY "currency_code", TO_CHAR("occurredAt" AT TIME ZONE ${timezone}, 'YYYY-MM')
    `;
    return new Map(rows.filter((row) => row.currencyCode !== null).map((row) => [
      `${row.currencyCode}:${row.monthKey}`,
      row.amount instanceof Prisma.Decimal ? row.amount : new Prisma.Decimal(row.amount),
    ]));
  }

  async getRevenueSetup(tenantId: string) {
    const [tenant, pipelines, targets, users, groups, currencies, openDealsWithoutOwner] = await Promise.all([
      this.prisma.tenant.findUniqueOrThrow({
        where: { id: tenantId },
        select: { reportingTimezone: true, defaultCurrencyCode: true },
      }),
      this.prisma.pipeline.findMany({
        where: { tenantId },
        select: {
          id: true,
          name: true,
          stages: { orderBy: { order: 'asc' }, select: { id: true, name: true, winProbability: true, winProbabilityConfigured: true, agingThresholdDays: true } },
        },
      }),
      this.prisma.revenueTarget.findMany({
        where: { tenantId, effectiveTo: null },
        orderBy: [{ periodStart: 'asc' }, { scope: 'asc' }],
      }),
      this.prisma.user.findMany({ where: { tenantId }, select: { id: true, name: true, email: true } }),
      this.prisma.userGroup.findMany({ where: { tenantId }, select: { id: true, name: true } }),
      this.prisma.deal.groupBy({ by: ['currencyCode'], where: { tenantId } }),
      this.prisma.deal.count({ where: { tenantId, status: { in: OPEN_STATUSES }, ownerId: null } }),
    ]);
    return {
      ...tenant,
      pipelines: pipelines.map((pipeline) => ({
        ...pipeline,
        stages: pipeline.stages.map((stage) => ({
          ...stage,
          winProbability: stage.winProbability.toFixed(4),
        })),
      })),
      targets: targets.map((target) => ({ ...target, amount: target.amount.toFixed(4) })),
      users: users.map((user) => ({ id: user.id, name: user.name || user.email })),
      groups,
      currencies: currencies.map((item) => item.currencyCode).filter((value): value is string => value !== null),
      readiness: { openDealsWithoutOwner },
    };
  }

  async updateRevenueSettings(tenantId: string, input: { reportingTimezone?: string; defaultCurrencyCode?: string | null }) {
    if (input.reportingTimezone) {
      // Intl validates against the runtime IANA timezone database.
      new Intl.DateTimeFormat('en-US', { timeZone: input.reportingTimezone }).format(new Date());
    }
    const defaultCurrencyCode = input.defaultCurrencyCode === undefined
      ? undefined
      : input.defaultCurrencyCode?.toUpperCase() ?? null;
    return this.prisma.tenant.update({
      where: { id: tenantId },
      data: { ...input, defaultCurrencyCode },
      select: { reportingTimezone: true, defaultCurrencyCode: true },
    });
  }

  async resolveLegacyDealCurrency(tenantId: string, currencyCode: string): Promise<{ resolved: number; currencyCode: string }> {
    const result = await this.prisma.deal.updateMany({
      where: { tenantId, currencyCode: null },
      data: { currencyCode: currencyCode.toUpperCase() },
    });
    return { resolved: result.count, currencyCode: currencyCode.toUpperCase() };
  }

  async updateStageForecastSettings(
    tenantId: string,
    stageId: string,
    input: { winProbability?: number; agingThresholdDays?: number | null },
  ) {
    const stage = await this.prisma.pipelineStage.findFirst({
      where: { id: stageId, pipeline: { tenantId } },
      select: { id: true },
    });
    if (!stage) throw new Error('Pipeline stage not found for this tenant.');
    return this.prisma.pipelineStage.update({
      where: { id: stageId },
      data: { ...input, ...(input.winProbability !== undefined ? { winProbabilityConfigured: true } : {}) },
    });
  }

  async upsertRevenueTarget(tenantId: string, input: RevenueTargetInput, actorUserId: string) {
    if (input.periodStart >= input.periodEnd) throw new Error('Target period end must be after its start.');
    if (input.scope === 'PIPELINE') {
      const exists = await this.prisma.pipeline.count({ where: { id: input.pipelineId, tenantId } });
      if (!input.pipelineId || !exists) throw new Error('Target pipeline does not belong to this tenant.');
    }
    if (input.scope === 'OWNER') {
      const exists = await this.prisma.user.count({ where: { id: input.ownerId, tenantId } });
      if (!input.ownerId || !exists) throw new Error('Target owner does not belong to this tenant.');
    }
    if (input.scope === 'TEAM') {
      const exists = await this.prisma.userGroup.count({ where: { id: input.groupId, tenantId } });
      if (!input.groupId || !exists) throw new Error('Target team does not belong to this tenant.');
    }
    return this.prisma.$transaction(async (tx) => {
      const selector = {
        tenantId,
        scope: input.scope,
        pipelineId: input.pipelineId ?? null,
        ownerId: input.ownerId ?? null,
        groupId: input.groupId ?? null,
        periodStart: input.periodStart,
        periodEnd: input.periodEnd,
        currencyCode: input.currencyCode.toUpperCase(),
        effectiveTo: null,
      };
      await tx.revenueTarget.updateMany({ where: selector, data: { effectiveTo: new Date() } });
      return tx.revenueTarget.create({
        data: {
          ...selector,
          effectiveTo: undefined,
          amount: new Prisma.Decimal(input.amount),
          createdByUserId: actorUserId,
        },
      });
    });
  }

  async getPipelineStats(tenantId: string): Promise<PipelineStats[]> {
    const groups = await this.prisma.deal.groupBy({
      by: ['pipelineStageId', 'currencyCode'],
      where: { tenantId },
      _count: { _all: true },
      _sum: { value: true },
      _avg: { value: true },
    });
    const stageIds = [...new Set(groups.map((group) => group.pipelineStageId).filter((id): id is string => id !== null))];
    const stages = await this.prisma.pipelineStage.findMany({
      where: { id: { in: stageIds } },
      select: { id: true, name: true },
    });
    const stageNames = new Map(stages.map((stage) => [stage.id, stage.name]));

    return groups.map((group) => ({
      stage: group.pipelineStageId ? stageNames.get(group.pipelineStageId) ?? 'Etapa removida' : 'Sem etapa',
      stageId: group.pipelineStageId,
      currencyCode: group.currencyCode,
      count: group._count._all,
      totalValue: group.currencyCode ? money(group._sum.value) : null,
      averageValue: group.currencyCode ? money(group._avg.value) : null,
    }));
  }

  async getConversionMetrics(tenantId: string): Promise<ConversionMetrics> {
    const [totalLeads, leadRecords] = await Promise.all([
      this.prisma.lead.count({ where: { tenantId } }),
      this.prisma.lead.findMany({ where: { tenantId }, select: { id: true, createdAt: true } }),
    ]);
    const conversionEvents = await this.prisma.leadConversionEvent.findMany({
      where: { tenantId },
      select: { leadId: true, convertedAt: true },
    });
    const createdAtByLead = new Map(leadRecords.map((lead) => [lead.id, lead.createdAt]));
    const convertedLeads = new Set(conversionEvents.map((event) => event.leadId)).size;
    const durations = conversionEvents.flatMap((event) => {
      const createdAt = createdAtByLead.get(event.leadId);
      return createdAt ? [event.convertedAt.getTime() - createdAt.getTime()] : [];
    }).sort((a, b) => a - b);

    return {
      totalLeads,
      convertedLeads,
      conversionRate: totalLeads ? (convertedLeads / totalLeads) * 100 : null,
      averageTimeToConversion: durations.length
        ? durations.reduce((total, duration) => total + duration, 0) / durations.length / 86_400_000
        : null,
    };
  }

  async getCohortMetrics(tenantId: string, filters: Pick<RevenueMetricFilters, 'cohortStart' | 'cohortEnd'> = {}): Promise<CohortMetrics> {
    const tenant = await this.prisma.tenant.findUnique({ where: { id: tenantId }, select: { reportingTimezone: true } });
    const timezone = tenant?.reportingTimezone ?? 'UTC';
    const cohortStart = dateOnlyBoundary(filters.cohortStart, timezone);
    const cohortEnd = dateOnlyBoundary(filters.cohortEnd, timezone, true);
    if (cohortStart && cohortEnd && cohortStart >= cohortEnd) throw new Error('Cohort period end must be after its start.');
    const now = new Date();
    const lookback = new Date(now);
    lookback.setUTCMonth(lookback.getUTCMonth() - 24);
    const leads = await this.prisma.lead.findMany({
      where: {
        tenantId,
        createdAt: { gte: cohortStart && cohortStart > lookback ? cohortStart : lookback, ...(cohortEnd ? { lt: cohortEnd } : {}) },
      },
      select: { id: true, createdAt: true },
    });
    const events = await this.prisma.leadConversionEvent.findMany({
      where: { tenantId, leadId: { in: leads.map((lead) => lead.id) } },
      select: { leadId: true, convertedAt: true },
    });
    const eventsByLead = new Map(events.map((event) => [event.leadId, event.convertedAt]));
    const cohorts = new Map<string, typeof leads>();
    for (const lead of leads) {
      const parts = localDateParts(lead.createdAt, timezone);
      const key = `${parts.year}-${String(parts.month).padStart(2, '0')}`;
      cohorts.set(key, [...(cohorts.get(key) ?? []), lead]);
    }
    const conversionCohorts = [...cohorts.entries()].sort(([left], [right]) => left.localeCompare(right)).map(([cohortMonth, members]) => {
      const [year, month] = cohortMonth.split('-').map(Number);
      const cohortEnd = zonedMidnight(year, month + 1, 1, timezone);
      const mature = cohortEnd.getTime() + 30 * 86_400_000 <= now.getTime();
      const convertedWithin30Days = members.filter((lead) => {
        const convertedAt = eventsByLead.get(lead.id);
        const elapsed = convertedAt ? convertedAt.getTime() - lead.createdAt.getTime() : undefined;
        return elapsed !== undefined && elapsed >= 0 && elapsed <= 30 * 86_400_000;
      }).length;
      return {
        cohortMonth,
        leadCount: members.length,
        convertedWithin30Days,
        conversionRate30Days: mature && members.length ? convertedWithin30Days / members.length * 100 : null,
        maturity: mature ? 'MATURE' as const : 'IMMATURE' as const,
      };
    });

    const outcomeEvents = await this.prisma.dealOutcomeEvent.findMany({
      where: { tenantId, occurredAt: { gte: lookback } },
      orderBy: [{ occurredAt: 'asc' }, { id: 'asc' }],
      select: { dealId: true, fromStatus: true, toStatus: true, occurredAt: true },
    });
    const dealIds = [...new Set(outcomeEvents.map((event) => event.dealId))];
    const dealStarts = await this.prisma.deal.findMany({
      where: { tenantId, id: { in: dealIds } },
      select: { id: true, createdAt: true },
    });
    const startByDeal = new Map(dealStarts.map((deal) => [deal.id, deal.createdAt]));
    const cycleDays: number[] = [];
    const cycleStarts = new Map(startByDeal);
    for (const event of outcomeEvents) {
      if (CLOSED_STATUSES.has(event.toStatus)) {
        const start = cycleStarts.get(event.dealId);
        if (start) {
          const duration = (event.occurredAt.getTime() - start.getTime()) / 86_400_000;
          if (duration >= 0) cycleDays.push(duration);
        }
        cycleStarts.delete(event.dealId);
      } else if (event.fromStatus && CLOSED_STATUSES.has(event.fromStatus) && OPEN_STATUSES.includes(event.toStatus)) {
        cycleStarts.set(event.dealId, event.occurredAt);
      }
    }
    cycleDays.sort((a, b) => a - b);
    const percentile = (values: number[], value: number) => values.length ? values[Math.max(0, Math.ceil(values.length * value) - 1)] : null;
    const median = cycleDays.length
      ? cycleDays.length % 2 === 0
        ? (cycleDays[cycleDays.length / 2 - 1] + cycleDays[cycleDays.length / 2]) / 2
        : cycleDays[Math.floor(cycleDays.length / 2)]
      : null;
    const immatureOpenDeals = await this.prisma.deal.count({ where: { tenantId, status: { in: OPEN_STATUSES }, createdAt: { gte: lookback } } });
    return {
      definition: { timezone, cohortStart: cohortStart ?? null, cohortEnd: cohortEnd ?? null, observationWindowDays: 30, lastUpdatedAt: now },
      conversionCohorts,
      salesCycle: {
        cycleCount: cycleDays.length,
        medianDays: median,
        percentile90Days: percentile(cycleDays, 0.9),
        immatureOpenDeals,
      },
    };
  }

  async getOperationalMetrics(tenantId: string): Promise<OperationalMetrics> {
    const tenant = await this.prisma.tenant.findUnique({ where: { id: tenantId }, select: { reportingTimezone: true } });
    const timezone = tenant?.reportingTimezone ?? 'UTC';
    const today = localDateParts(new Date(), timezone);
    const periodStart = zonedMidnight(today.year, today.month, 1, timezone);
    const periodEnd = zonedMidnight(today.year, today.month + 1, 1, timezone);
    const expectedClosePeriodStart = new Date(Date.UTC(today.year, today.month - 1, 1));
    const expectedClosePeriodEnd = new Date(Date.UTC(today.year, today.month, 1));
    const now = new Date();
    const openWhere = { tenantId, status: { in: OPEN_STATUSES } };
    const [openDeals, missingExpectedCloseDate, missingCurrency, missingStage, missingStageProbability, missingNextActivity, targets, stageAging, movements, slippageRows, coverageGroups] = await Promise.all([
      this.prisma.deal.count({ where: openWhere }),
      this.prisma.deal.count({ where: { ...openWhere, expectedCloseAt: null } }),
      this.prisma.deal.count({ where: { ...openWhere, currencyCode: null } }),
      this.prisma.deal.count({ where: { ...openWhere, pipelineStageId: null } }),
      this.prisma.deal.count({
        where: {
          ...openWhere,
          OR: [
            { pipelineStageId: null },
            { pipelineStage: { is: { winProbabilityConfigured: false } } },
          ],
        },
      }),
      this.prisma.deal.count({
        where: {
          ...openWhere,
          tasks: { none: { status: { in: ['TODO', 'IN_PROGRESS'] }, dueDate: { gte: now } } },
        },
      }),
      this.prisma.revenueTarget.findMany({
        where: { tenantId, effectiveTo: null, periodStart: { lte: expectedClosePeriodStart }, periodEnd: { gte: expectedClosePeriodEnd } },
        select: { scope: true, pipelineId: true, ownerId: true, groupId: true, amount: true, currencyCode: true },
      }),
      this.prisma.$queryRaw<Array<{ stageId: string; stage: string; stageOrder: number; thresholdDays: number | null; dealCount: number; averageAgeDays: number | null; overdueDeals: number }>>`
        SELECT ps."id" AS "stageId", ps."name" AS "stage", ps."order" AS "stageOrder", ps."aging_threshold_days" AS "thresholdDays",
          COUNT(d."id")::int AS "dealCount",
          AVG(EXTRACT(EPOCH FROM (NOW() - COALESCE(last_move."createdAt", d."createdAt"))) / 86400)::double precision AS "averageAgeDays",
          COUNT(d."id") FILTER (WHERE ps."aging_threshold_days" IS NOT NULL
            AND NOW() - COALESCE(last_move."createdAt", d."createdAt") > make_interval(days => ps."aging_threshold_days"))::int AS "overdueDeals"
        FROM "PipelineStage" ps
        INNER JOIN "Pipeline" p ON p."id" = ps."pipelineId"
        LEFT JOIN "Deal" d ON d."pipelineStageId" = ps."id" AND d."tenantId" = p."tenantId"
          AND d."status" IN ('QUALIFIED', 'PROPOSAL', 'NEGOTIATION')
        LEFT JOIN LATERAL (
          SELECT sm."createdAt" FROM "StageMovementHistory" sm
          WHERE sm."dealId" = d."id" ORDER BY sm."createdAt" DESC LIMIT 1
        ) last_move ON true
        WHERE p."tenantId" = ${tenantId}
        GROUP BY ps."id", ps."name", ps."aging_threshold_days"
      `,
      this.prisma.stageMovementHistory.groupBy({
        by: ['fromStageId', 'toStageId'],
        where: { deal: { tenantId }, createdAt: { gte: new Date(now.getTime() - 365 * 86_400_000) } },
        _count: { _all: true },
      }),
      this.prisma.$queryRaw<Array<{ movedLater: number; totalMoved: number; averageDaysSlipped: number | null }>>`
        SELECT
          COUNT(*) FILTER (WHERE "from_expected_close_at" IS NOT NULL AND "to_expected_close_at" > "from_expected_close_at")::int AS "movedLater",
          COUNT(*) FILTER (WHERE "from_expected_close_at" IS NOT NULL AND "to_expected_close_at" IS NOT NULL)::int AS "totalMoved",
          AVG(("to_expected_close_at" - "from_expected_close_at")::double precision)
            FILTER (WHERE "from_expected_close_at" IS NOT NULL AND "to_expected_close_at" > "from_expected_close_at")::double precision AS "averageDaysSlipped"
        FROM "DealExpectedCloseEvent"
        WHERE "tenant_id" = ${tenantId} AND "occurred_at" >= ${new Date(now.getTime() - 365 * 86_400_000)}
      `,
      this.prisma.$queryRaw<Array<{ scope: RevenueTargetScope; scopeId: string | null; currencyCode: string; amount: Prisma.Decimal }>>`
        WITH eligible AS (
          SELECT d."id", d."value", d."currencyCode", d."ownerId", p."id" AS "pipelineId"
          FROM "Deal" d
          LEFT JOIN "PipelineStage" ps ON ps."id" = d."pipelineStageId"
          LEFT JOIN "Pipeline" p ON p."id" = ps."pipelineId"
          WHERE d."tenantId" = ${tenantId}
            AND d."status" IN ('QUALIFIED', 'PROPOSAL', 'NEGOTIATION')
            AND d."expectedCloseAt" >= ${expectedClosePeriodStart}
            AND d."expectedCloseAt" < ${expectedClosePeriodEnd}
            AND d."currencyCode" IS NOT NULL
        ), team_scope AS (
          SELECT DISTINCT e."id" AS "dealId", ugm."groupId"
          FROM eligible e
          INNER JOIN "UserGroupMember" ugm ON ugm."userId" = e."ownerId"
          INNER JOIN "UserGroup" ug ON ug."id" = ugm."groupId" AND ug."tenantId" = ${tenantId}
          UNION
          SELECT DISTINCT e."id" AS "dealId", da."groupId"
          FROM eligible e
          INNER JOIN "DealAssignment" da ON da."dealId" = e."id"
          INNER JOIN "UserGroup" ug ON ug."id" = da."groupId" AND ug."tenantId" = ${tenantId}
        )
        SELECT 'TENANT'::text AS "scope", NULL::text AS "scopeId", e."currencyCode", SUM(e."value")::numeric(20, 4) AS "amount"
          FROM eligible e GROUP BY e."currencyCode"
        UNION ALL
        SELECT 'PIPELINE'::text, e."pipelineId", e."currencyCode", SUM(e."value")::numeric(20, 4)
          FROM eligible e WHERE e."pipelineId" IS NOT NULL GROUP BY e."pipelineId", e."currencyCode"
        UNION ALL
        SELECT 'OWNER'::text, e."ownerId", e."currencyCode", SUM(e."value")::numeric(20, 4)
          FROM eligible e WHERE e."ownerId" IS NOT NULL GROUP BY e."ownerId", e."currencyCode"
        UNION ALL
        SELECT 'TEAM'::text, team_scope."groupId", e."currencyCode", SUM(e."value")::numeric(20, 4)
          FROM eligible e INNER JOIN team_scope ON team_scope."dealId" = e."id"
          GROUP BY team_scope."groupId", e."currencyCode"
      `,
    ]);
    const coverageByKey = new Map(coverageGroups.map((group) => [`${group.scope}:${group.scopeId ?? ''}:${group.currencyCode}`, group.amount]));
    const coverageKeys = new Set<string>([
      ...coverageGroups.filter((group) => group.scope === 'TENANT').map((group) => `${group.scope}:${group.scopeId ?? ''}:${group.currencyCode}`),
      ...targets.map((target) => `${target.scope}:${target.pipelineId ?? target.ownerId ?? target.groupId ?? ''}:${target.currencyCode}`),
    ]);
    const pipelineCoverage = [...coverageKeys].map((key) => {
      const [scope, scopeId, currencyCode] = key.split(':') as [RevenueTargetScope, string, string];
      const value = coverageByKey.get(key) ?? new Prisma.Decimal(0);
      const target = targets.find((item) => item.scope === scope
        && (item.pipelineId ?? item.ownerId ?? item.groupId ?? '') === scopeId
        && item.currencyCode === currencyCode)?.amount;
      return {
        scope,
        scopeId: scopeId || null,
        currencyCode,
        eligibleValue: value.toFixed(4),
        targetValue: target?.toFixed(4) ?? null,
        coverageRatio: target && !target.isZero() ? value.div(target).toNumber() : null,
        status: target && !target.isZero() ? 'READY' as const : 'NO_TARGET' as const,
      };
    });
    const stageOrders = new Map(stageAging.map((stage) => [stage.stageId, stage.stageOrder]));
    const stagePerformance = stageAging.map((stage) => {
      const entries = movements.filter((movement) => movement.toStageId === stage.stageId).reduce((sum, movement) => sum + movement._count._all, 0);
      const forwardTransitions = movements
        .filter((movement) => movement.fromStageId === stage.stageId && movement.toStageId !== null
          && (stageOrders.get(movement.toStageId) ?? -1) > stage.stageOrder)
        .reduce((sum, movement) => sum + movement._count._all, 0);
      return {
        stageId: stage.stageId,
        stage: stage.stage,
        entries,
        forwardTransitions,
        conversionRate: entries ? forwardTransitions / entries * 100 : null,
        averageAgeDays: stage.averageAgeDays,
        overdueDeals: stage.overdueDeals,
        agingThresholdDays: stage.thresholdDays,
      };
    });
    const slippage = slippageRows[0] ?? { movedLater: 0, totalMoved: 0, averageDaysSlipped: null };
    return {
      periodStart,
      periodEnd,
      timezone,
      pipelineCoverage,
      stagePerformance,
      closeDateSlippage: slippage,
      missingNextActivity: { openDeals, missingCount: missingNextActivity, missingRate: openDeals ? missingNextActivity / openDeals * 100 : null },
      dataQuality: { openDeals, missingExpectedCloseDate, missingCurrency, missingStage, missingStageProbability },
    };
  }

  async getDataQualityRecords(tenantId: string) {
    const now = new Date();
    const where: Prisma.DealWhereInput = {
      tenantId,
      OR: [
        {
          status: { in: OPEN_STATUSES },
          OR: [
            { expectedCloseAt: null }, { currencyCode: null }, { ownerId: null }, { pipelineStageId: null },
            { pipelineStage: { is: { winProbabilityConfigured: false } } },
            { tasks: { none: { status: { in: ['TODO', 'IN_PROGRESS'] }, dueDate: { gte: now } } } },
          ],
        },
        { status: { in: [DealStatus.WON, DealStatus.LOST] }, closeDateProvenance: DealCloseDateProvenance.IMPORTED_UNVERIFIED },
      ],
    };
    const [total, deals] = await Promise.all([
      this.prisma.deal.count({ where }),
      this.prisma.deal.findMany({
        where,
        orderBy: { updatedAt: 'asc' },
        take: 100,
        select: {
          id: true, title: true, expectedCloseAt: true, currencyCode: true, ownerId: true,
          pipelineStageId: true, status: true, closeDateProvenance: true,
          pipelineStage: { select: { name: true, winProbabilityConfigured: true } },
          tasks: { where: { status: { in: ['TODO', 'IN_PROGRESS'] }, dueDate: { gte: now } }, select: { id: true }, take: 1 },
        },
      }),
    ]);
    return {
      total,
      limit: 100,
      records: deals.map((deal) => ({
        id: deal.id,
        title: deal.title,
        reasons: [
          ...(CLOSED_STATUSES.has(deal.status) && deal.closeDateProvenance === DealCloseDateProvenance.IMPORTED_UNVERIFIED ? ['DATA_FECHAMENTO_HISTORICA_NAO_VERIFICADA'] : []),
          ...(!CLOSED_STATUSES.has(deal.status) && !deal.expectedCloseAt ? ['SEM_DATA_DE_FECHAMENTO'] : []),
          ...(!CLOSED_STATUSES.has(deal.status) && !deal.currencyCode ? ['SEM_MOEDA'] : []),
          ...(!CLOSED_STATUSES.has(deal.status) && !deal.ownerId ? ['SEM_RESPONSAVEL'] : []),
          ...(!CLOSED_STATUSES.has(deal.status) && !deal.pipelineStageId ? ['SEM_ETAPA'] : []),
          ...(!CLOSED_STATUSES.has(deal.status) && deal.pipelineStageId && !deal.pipelineStage?.winProbabilityConfigured ? ['SEM_PROBABILIDADE'] : []),
          ...(!CLOSED_STATUSES.has(deal.status) && deal.tasks.length === 0 ? ['SEM_PROXIMA_ATIVIDADE'] : []),
        ],
      })),
    };
  }

  async getDealMetrics(tenantId: string, filters: RevenueMetricFilters = {}): Promise<DealMetrics> {
    const tenant = await this.prisma.tenant.findUnique({ where: { id: tenantId }, select: { reportingTimezone: true } });
    const timezone = tenant?.reportingTimezone ?? 'UTC';
    const periodStart = dateOnlyBoundary(filters.closePeriodStart, timezone);
    const periodEnd = dateOnlyBoundary(filters.closePeriodEnd, timezone, true);
    const dealWhere: Prisma.DealWhereInput = {
      tenantId,
      ...(filters.ownerId ? { ownerId: filters.ownerId } : {}),
      ...(filters.currencyCode ? { currencyCode: filters.currencyCode.toUpperCase() } : {}),
      ...(filters.pipelineId ? { pipelineStage: { pipelineId: filters.pipelineId } } : {}),
      ...(filters.freshnessDays ? { updatedAt: { gte: new Date(Date.now() - filters.freshnessDays * 86_400_000) } } : {}),
      ...(filters.completeness === 'COMPLETE' ? {
        AND: [
          { expectedCloseAt: { not: null } }, { currencyCode: { not: null } }, { ownerId: { not: null } },
          { pipelineStageId: { not: null } }, { pipelineStage: { winProbabilityConfigured: true } },
        ],
      } : filters.completeness === 'INCOMPLETE' ? {
        OR: [
          { expectedCloseAt: null }, { currencyCode: null }, { ownerId: null }, { pipelineStageId: null },
          { pipelineStage: { winProbabilityConfigured: false } },
        ],
      } : {}),
    };
    const [totalDeals, groupedValues] = await Promise.all([
      this.prisma.deal.count({ where: dealWhere }),
      this.prisma.deal.groupBy({
        by: ['currencyCode'],
        where: dealWhere,
        _count: { _all: true },
        _sum: { value: true },
        _avg: { value: true },
      }),
    ]);
    const scopedDealIds = filters.ownerId || filters.pipelineId || filters.freshnessDays || filters.completeness && filters.completeness !== 'ALL'
      ? (await this.prisma.deal.findMany({ where: dealWhere, select: { id: true } })).map((deal) => deal.id)
      : undefined;
    const outcomeGroups = await this.prisma.dealOutcomeEvent.groupBy({
      by: ['toStatus', 'currencyCode'],
      where: {
        tenantId,
        toStatus: { in: [DealStatus.WON, DealStatus.LOST] },
        ...(filters.currencyCode ? { currencyCode: filters.currencyCode.toUpperCase() } : {}),
        ...(periodStart || periodEnd ? {
          occurredAt: {
              ...(periodStart ? { gte: periodStart } : {}),
              ...(periodEnd ? { lt: periodEnd } : {}),
          },
        } : {}),
        ...(scopedDealIds ? { dealId: { in: scopedDealIds } } : {}),
      },
      _count: { _all: true },
      _sum: { outcomeAmount: true },
    });
    const totalByCurrency = groupedValues.map((group) => ({
      currencyCode: group.currencyCode,
      amount: group.currencyCode ? money(group._sum.value) : null,
      count: group._count._all,
    }));
    const closedCycles = outcomeGroups.reduce((total, group) => total + group._count._all, 0);
    const wonDeals = outcomeGroups.filter((group) => group.toStatus === DealStatus.WON).reduce((total, group) => total + group._count._all, 0);
    const lostDeals = outcomeGroups.filter((group) => group.toStatus === DealStatus.LOST).reduce((total, group) => total + group._count._all, 0);
    const wonValueByCurrency = outcomeGroups.filter((group) => group.toStatus === DealStatus.WON).map((group) => ({
      currencyCode: group.currencyCode,
      amount: group.currencyCode ? money(group._sum.outcomeAmount) : null,
      count: group._count._all,
    }));
    const outcomeCurrencies = [...new Set(outcomeGroups.map((group) => group.currencyCode))];
    const valueWinRateByCurrency = outcomeCurrencies.map((currencyCode) => {
      const won = outcomeGroups.find((group) => group.toStatus === DealStatus.WON && group.currencyCode === currencyCode)?._sum.outcomeAmount ?? new Prisma.Decimal(0);
      const lost = outcomeGroups.find((group) => group.toStatus === DealStatus.LOST && group.currencyCode === currencyCode)?._sum.outcomeAmount ?? new Prisma.Decimal(0);
      const denominator = won.plus(lost);
      return {
        currencyCode,
        rate: currencyCode === null || denominator.isZero() ? null : won.div(denominator).mul(100).toNumber(),
        wonValue: currencyCode ? won.toFixed(4) : null,
        lostValue: currencyCode ? lost.toFixed(4) : null,
      };
    });
    const knownCurrencies = groupedValues.filter((group) => group.currencyCode !== null);
    const singleCurrency = knownCurrencies.length === 1 && groupedValues.length === 1 ? knownCurrencies[0] : null;

    return {
      totalDeals,
      totalValue: singleCurrency ? money(singleCurrency._sum.value) : null,
      averageValue: singleCurrency ? money(singleCurrency._avg.value) : null,
      currencyCode: singleCurrency?.currencyCode ?? null,
      totalByCurrency,
      wonDeals,
      lostDeals,
      closedCycles,
      winRate: closedCycles ? (wonDeals / closedCycles) * 100 : null,
      valueWinRateByCurrency,
      wonValueByCurrency,
      winRateDefinition: {
        version: 'revenue-v1',
        formula: 'Ciclos ganhos / (ciclos ganhos + ciclos perdidos) × 100',
        population: 'Ciclos fechados no período; negócios abertos não entram no denominador.',
        periodStart: periodStart ?? null,
        periodEnd: periodEnd ?? null,
        timezone,
        currencyBasis: 'Valores agrupados por moeda ISO; nenhuma conversão cambial é aplicada.',
        lastUpdatedAt: new Date(),
        filters,
      },
    };
  }

  async getClosedOutcomeRecords(
    tenantId: string,
    filters: RevenueMetricFilters = {},
    pagination: { limit?: number; offset?: number } = {},
  ) {
    const dealWhere: Prisma.DealWhereInput = {
      tenantId,
      ...(filters.ownerId ? { ownerId: filters.ownerId } : {}),
      ...(filters.currencyCode ? { currencyCode: filters.currencyCode.toUpperCase() } : {}),
      ...(filters.pipelineId ? { pipelineStage: { pipelineId: filters.pipelineId } } : {}),
      ...(filters.freshnessDays ? { updatedAt: { gte: new Date(Date.now() - filters.freshnessDays * 86_400_000) } } : {}),
      ...(filters.completeness === 'COMPLETE' ? {
        AND: [
          { expectedCloseAt: { not: null } }, { currencyCode: { not: null } }, { ownerId: { not: null } },
          { pipelineStageId: { not: null } }, { pipelineStage: { winProbabilityConfigured: true } },
        ],
      } : filters.completeness === 'INCOMPLETE' ? {
        OR: [
          { expectedCloseAt: null }, { currencyCode: null }, { ownerId: null }, { pipelineStageId: null },
          { pipelineStage: { winProbabilityConfigured: false } },
        ],
      } : {}),
    };
    const tenant = await this.prisma.tenant.findUnique({ where: { id: tenantId }, select: { reportingTimezone: true } });
    const timezone = tenant?.reportingTimezone ?? 'UTC';
    const periodStart = dateOnlyBoundary(filters.closePeriodStart, timezone);
    const periodEnd = dateOnlyBoundary(filters.closePeriodEnd, timezone, true);
    const scopedDealIds = filters.ownerId || filters.pipelineId || filters.freshnessDays || filters.completeness && filters.completeness !== 'ALL'
      ? (await this.prisma.deal.findMany({ where: dealWhere, select: { id: true } })).map((deal) => deal.id)
      : undefined;
    const outcomeWhere: Prisma.DealOutcomeEventWhereInput = {
        tenantId,
        toStatus: { in: [DealStatus.WON, DealStatus.LOST] },
        ...(filters.currencyCode ? { currencyCode: filters.currencyCode.toUpperCase() } : {}),
        ...(periodStart || periodEnd ? {
          occurredAt: {
            ...(periodStart ? { gte: periodStart } : {}),
            ...(periodEnd ? { lt: periodEnd } : {}),
          },
        } : {}),
        ...(scopedDealIds ? { dealId: { in: scopedDealIds } } : {}),
      };
    const [total, outcomes] = await Promise.all([
      this.prisma.dealOutcomeEvent.count({ where: outcomeWhere }),
      this.prisma.dealOutcomeEvent.findMany({
        where: outcomeWhere,
      orderBy: [{ occurredAt: 'desc' }, { id: 'desc' }],
      ...(pagination.limit === undefined ? {} : { take: pagination.limit }),
      ...(pagination.offset === undefined ? {} : { skip: pagination.offset }),
      select: { id: true, dealId: true, toStatus: true, outcomeAmount: true, currencyCode: true, occurredAt: true },
      }),
    ]);
    const deals = await this.prisma.deal.findMany({
      where: { tenantId, id: { in: [...new Set(outcomes.map((event) => event.dealId))] } },
      select: { id: true, title: true },
    });
    const titles = new Map(deals.map((deal) => [deal.id, deal.title]));
    return { total, limit: pagination.limit ?? total, offset: pagination.offset ?? 0, records: outcomes.map((event) => ({
      id: event.id.toString(),
      dealId: event.dealId,
      title: titles.get(event.dealId) ?? 'Oportunidade removida',
      outcome: event.toStatus,
      amount: event.currencyCode ? event.outcomeAmount.toFixed(4) : null,
      currencyCode: event.currencyCode,
      occurredAt: event.occurredAt,
    })) };
  }

  async exportClosedOutcomeCsv(tenantId: string, filters: RevenueMetricFilters = {}): Promise<string> {
    const { records, total } = await this.getClosedOutcomeRecords(tenantId, filters);
    const tenant = await this.prisma.tenant.findUnique({ where: { id: tenantId }, select: { reportingTimezone: true } });
    const timezone = tenant?.reportingTimezone ?? 'UTC';
    const quote = (value: string | number | null) => `"${String(value ?? '').replaceAll('"', '""')}"`;
    return [
      ['Record Type', 'Outcome ID', 'Deal ID', 'Deal', 'Outcome', 'Amount', 'Currency', 'Metric Definition', 'Period Start', 'Period End (exclusive)', 'Timezone', 'Currency Filter', 'Owner Filter', 'Pipeline Filter', 'Freshness Days', 'Completeness', 'Eligible Cycle Count'].map(quote).join(','),
      ['METADATA', null, null, null, null, null, null, 'Won cycles / (won + lost) cycles', filters.closePeriodStart ?? null, filters.closePeriodEnd ?? null, timezone, filters.currencyCode?.toUpperCase() ?? null, filters.ownerId ?? null, filters.pipelineId ?? null, filters.freshnessDays ?? null, filters.completeness ?? 'ALL', String(total)].map(quote).join(','),
      ...records.map((record) => [
        'RECORD', record.id, record.dealId, record.title, record.outcome, record.amount, record.currencyCode,
        'Won cycles / (won + lost) cycles', filters.closePeriodStart ?? null, filters.closePeriodEnd ?? null,
        timezone, filters.currencyCode?.toUpperCase() ?? null, filters.ownerId ?? null, filters.pipelineId ?? null, filters.freshnessDays ?? null, filters.completeness ?? 'ALL', String(total),
      ].map(quote).join(',')),
    ].join('\n');
  }

  async getOwnerPerformance(tenantId: string): Promise<OwnerPerformance[]> {
    const [dealGroups, leadGroups, owners] = await Promise.all([
      this.prisma.deal.groupBy({
        by: ['ownerId', 'currencyCode'],
        where: { tenantId, ownerId: { not: null } },
        _count: { _all: true },
        _sum: { value: true },
      }),
      this.prisma.lead.groupBy({
        by: ['ownerId', 'status'],
        where: { tenantId, ownerId: { not: null } },
        _count: { _all: true },
      }),
      this.prisma.user.findMany({ where: { tenantId }, select: { id: true, name: true, email: true } }),
    ]);
    const ownerNames = new Map(owners.map((owner) => [owner.id, owner.name || owner.email]));
    const ids = new Set([...dealGroups.map((group) => group.ownerId), ...leadGroups.map((group) => group.ownerId)].filter((id): id is string => id !== null));

    return [...ids].map((ownerId) => {
      const ownerDeals = dealGroups.filter((group) => group.ownerId === ownerId);
      const ownerLeadGroups = leadGroups.filter((group) => group.ownerId === ownerId);
      const dealsCount = ownerDeals.reduce((sum, group) => sum + group._count._all, 0);
      const leadsCount = ownerLeadGroups.reduce((sum, group) => sum + group._count._all, 0);
      const converted = ownerLeadGroups.filter((group) => group.status === 'CONVERTED').reduce((sum, group) => sum + group._count._all, 0);
      const dealsValueByCurrency = ownerDeals.map((group) => ({
        currencyCode: group.currencyCode,
        amount: group.currencyCode ? money(group._sum.value) : null,
        count: group._count._all,
      }));
      const known = dealsValueByCurrency.filter((group) => group.currencyCode !== null);
      const onlyCurrency = known.length === 1 && dealsValueByCurrency.length === 1 ? known[0] : null;
      return {
        ownerId,
        ownerName: ownerNames.get(ownerId) ?? 'Usuário removido',
        dealsCount,
        dealsValue: onlyCurrency?.amount ?? null,
        currencyCode: onlyCurrency?.currencyCode ?? null,
        dealsValueByCurrency,
        leadsCount,
        conversionRate: leadsCount ? (converted / leadsCount) * 100 : null,
      };
    }).sort((a, b) => b.dealsCount - a.dealsCount);
  }

  async captureForecastSnapshots(capturedAt = new Date()): Promise<{ created: number; alreadyCaptured: number }> {
    const tenants = await this.prisma.tenant.findMany({
      select: { id: true, reportingTimezone: true, defaultCurrencyCode: true },
    });
    let created = 0;
    let alreadyCaptured = 0;

    for (const tenant of tenants) {
      const timezone = tenant.reportingTimezone || 'UTC';
      const localToday = localDateParts(capturedAt, timezone);
      const weekDay = new Date(Date.UTC(localToday.year, localToday.month - 1, localToday.day)).getUTCDay();
      const daysSinceMonday = (weekDay + 6) % 7;
      const captureWeekStart = new Date(Date.UTC(localToday.year, localToday.month - 1, localToday.day - daysSinceMonday));
      const currencyGroups = await this.prisma.deal.groupBy({
        by: ['currencyCode'],
        where: { tenantId: tenant.id, status: { in: OPEN_STATUSES } },
        _count: { _all: true },
      });
      const missingCloseGroups = await this.prisma.deal.groupBy({
        by: ['currencyCode'],
        where: { tenantId: tenant.id, status: { in: OPEN_STATUSES }, expectedCloseAt: null },
        _count: { _all: true },
      });
      const currencies = new Set(currencyGroups.map((group) => group.currencyCode).filter((value): value is string => !!value));
      if (tenant.defaultCurrencyCode) currencies.add(tenant.defaultCurrencyCode);
      if (!currencies.size) continue;
      const baselineByCurrency = new Map<string, Prisma.Decimal | null>();
      for (const currencyCode of currencies) {
        const months: Prisma.Decimal[] = [];
        let hasObservedOutcomes = false;
        for (let monthOffset = 3; monthOffset >= 1; monthOffset -= 1) {
          const date = new Date(Date.UTC(localToday.year, localToday.month - monthOffset - 1, 1));
          const monthStart = zonedMidnight(date.getUTCFullYear(), date.getUTCMonth() + 1, 1, timezone);
          const nextMonth = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 1));
          const monthEnd = zonedMidnight(nextMonth.getUTCFullYear(), nextMonth.getUTCMonth() + 1, 1, timezone);
          const outcomes = await this.prisma.dealOutcomeEvent.groupBy({
            by: ['toStatus'],
            where: {
              tenantId: tenant.id,
              currencyCode,
              toStatus: { in: [DealStatus.WON, DealStatus.LOST] },
              occurredAt: { gte: monthStart, lt: monthEnd },
            },
            _sum: { outcomeAmount: true },
            _count: { _all: true },
          });
          hasObservedOutcomes ||= outcomes.some((item) => item._count._all > 0);
          const won = outcomes.find((item) => item.toStatus === DealStatus.WON)?._sum.outcomeAmount;
          months.push(won ?? new Prisma.Decimal(0));
        }
        baselineByCurrency.set(currencyCode, hasObservedOutcomes
          ? months.reduce((sum, value) => sum.plus(value), new Prisma.Decimal(0)).div(3)
          : null);
      }
      const horizons = [30, 60, 90] as const;

      for (const [index, horizonDays] of horizons.entries()) {
        const periodStart = zonedMidnight(localToday.year, localToday.month + index + 1, 1, timezone);
        const periodEnd = zonedMidnight(localToday.year, localToday.month + index + 2, 1, timezone);
        const expectedDateStart = new Date(Date.UTC(localToday.year, localToday.month + index, 1));
        const expectedDateEnd = new Date(Date.UTC(localToday.year, localToday.month + index + 1, 1));
        for (const currencyCode of currencies) {
          const periodDeals = await this.prisma.deal.findMany({
            where: {
              tenantId: tenant.id,
              status: { in: OPEN_STATUSES },
              currencyCode,
              expectedCloseAt: { gte: expectedDateStart, lt: expectedDateEnd },
            },
            select: {
              id: true, title: true, ownerId: true, pipelineStageId: true, status: true,
              expectedCloseAt: true, value: true, currencyCode: true, forecastCategory: true,
              pipelineStage: { select: { pipelineId: true, winProbability: true, winProbabilityConfigured: true } },
            },
          });
          const weightedDeals = periodDeals.filter((deal) => deal.pipelineStage?.winProbabilityConfigured);
          const totalOpenValue = periodDeals.reduce((sum, deal) => sum.plus(deal.value), new Prisma.Decimal(0));
          const weightedValue = weightedDeals.reduce(
            (sum, deal) => sum.plus(deal.value.mul(deal.pipelineStage!.winProbability)),
            new Prisma.Decimal(0),
          );
          const eligibleDealCount = periodDeals.length;
          const inputCoverage = eligibleDealCount ? weightedDeals.length / eligibleDealCount : 0;
          const baselineValue = baselineByCurrency.get(currencyCode) ?? null;

          try {
            await this.prisma.$transaction(async (tx) => {
              const snapshot = await tx.forecastSnapshot.create({
                data: {
                  tenantId: tenant.id,
                  capturedAt,
                  captureWeekStart,
                  periodStart,
                  periodEnd,
                  horizonDays,
                  currencyCode,
                  totalOpenValue,
                  weightedValue,
                  entryCount: periodDeals.length,
                  eligibleDealCount,
                  missingExpectedCloseCount: missingCloseGroups.find((group) => group.currencyCode === currencyCode)?._count._all ?? 0,
                  missingStageProbabilityCount: periodDeals.length - weightedDeals.length,
                  inputCoverage: new Prisma.Decimal(inputCoverage.toFixed(4)),
                  baselineValue,
                  entries: {
                    create: periodDeals.map((deal) => ({
                      dealId: deal.id,
                      dealTitle: deal.title,
                      ownerId: deal.ownerId,
                      pipelineId: deal.pipelineStage?.pipelineId ?? null,
                      stageId: deal.pipelineStageId,
                      expectedCloseAt: deal.expectedCloseAt,
                      amount: deal.value,
                      currencyCode: deal.currencyCode,
                  stageProbability: deal.pipelineStage?.winProbabilityConfigured ? deal.pipelineStage.winProbability : null,
                      forecastCategory: deal.forecastCategory,
                      weightedAmount: deal.pipelineStage?.winProbabilityConfigured ? deal.value.mul(deal.pipelineStage.winProbability) : null,
                      status: deal.status,
                    })),
                  },
                },
                select: { id: true },
              });
              return snapshot.id;
            });
            created += 1;
          } catch (error) {
            if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
              alreadyCaptured += 1;
              continue;
            }
            throw error;
          }
        }
      }
    }
    return { created, alreadyCaptured };
  }

  async getForecastAccuracy(tenantId: string): Promise<Array<{
    horizonDays: number;
    currencyCode: string;
    sampleCount: number;
    coverage: number | null;
    actualRevenueTotal: string;
    wape: number | null;
    bias: number | null;
    baselineWape: number | null;
    status: 'READY' | 'INSUFFICIENT_HISTORY' | 'ZERO_ACTUALS';
  }>> {
    const snapshots = await this.prisma.forecastSnapshot.findMany({
      where: { tenantId, periodEnd: { lte: new Date() } },
      orderBy: { capturedAt: 'asc' },
    });
    if (!snapshots.length) return [];
    const tenant = await this.prisma.tenant.findUnique({ where: { id: tenantId }, select: { reportingTimezone: true } });
    const timezone = tenant?.reportingTimezone ?? 'UTC';
    const actualsByMonth = await this.getWonActualsByLocalMonth(
      tenantId,
      timezone,
      new Date(Math.min(...snapshots.map((snapshot) => snapshot.periodStart.getTime()))),
      new Date(Math.max(...snapshots.map((snapshot) => snapshot.periodEnd.getTime()))),
    );
    const groups = new Map<string, typeof snapshots>();
    const selectedByTargetPeriod = new Map<string, (typeof snapshots)[number]>();
    for (const snapshot of snapshots) {
      // Score one forecast per target month and horizon. Repeated weekly snapshots
      // of the same target period are not independent accuracy samples.
      if (snapshot.capturedAt >= snapshot.periodStart) continue;
      const targetKey = `${snapshot.horizonDays}:${snapshot.currencyCode}:${snapshot.periodStart.toISOString()}:${snapshot.periodEnd.toISOString()}`;
      const current = selectedByTargetPeriod.get(targetKey);
      const distance = Math.abs((snapshot.periodStart.getTime() - snapshot.capturedAt.getTime()) / 86_400_000 - snapshot.horizonDays);
      const currentDistance = current
        ? Math.abs((current.periodStart.getTime() - current.capturedAt.getTime()) / 86_400_000 - current.horizonDays)
        : Number.POSITIVE_INFINITY;
      // A weekly capture can be a few days away from the nominal horizon. Beyond
      // one week it is a different forecast horizon and must not be relabeled.
      if (distance > 7) continue;
      if (!current || distance < currentDistance) selectedByTargetPeriod.set(targetKey, snapshot);
    }
    for (const snapshot of selectedByTargetPeriod.values()) {
      const key = `${snapshot.horizonDays}:${snapshot.currencyCode}`;
      groups.set(key, [...(groups.get(key) ?? []), snapshot]);
    }
    const results: Array<{
      horizonDays: number;
      currencyCode: string;
      sampleCount: number;
      coverage: number | null;
      actualRevenueTotal: string;
      wape: number | null;
      bias: number | null;
      baselineWape: number | null;
      status: 'READY' | 'INSUFFICIENT_HISTORY' | 'ZERO_ACTUALS';
    }> = [];
    for (const group of groups.values()) {
      const samples: Array<{
        forecast: Prisma.Decimal;
        actual: Prisma.Decimal;
        baseline: Prisma.Decimal | null;
        coverage: number;
      }> = [];
      for (const snapshot of group) {
        const parts = localDateParts(snapshot.periodStart, timezone);
        const monthKey = `${snapshot.currencyCode}:${parts.year}-${String(parts.month).padStart(2, '0')}`;
        samples.push({
          forecast: snapshot.weightedValue,
          actual: actualsByMonth.get(monthKey) ?? new Prisma.Decimal(0),
          baseline: snapshot.baselineValue,
          coverage: snapshot.inputCoverage.toNumber(),
        });
      }
      const actualTotal = samples.reduce((sum, sample) => sum.plus(sample.actual), new Prisma.Decimal(0));
      const forecastError = samples.reduce((sum, sample) => sum.plus(sample.forecast.minus(sample.actual).abs()), new Prisma.Decimal(0));
      const signedError = samples.reduce((sum, sample) => sum.plus(sample.forecast.minus(sample.actual)), new Prisma.Decimal(0));
      const baselineError = samples.reduce((sum, sample) => sample.baseline ? sum.plus(sample.baseline.minus(sample.actual).abs()) : sum, new Prisma.Decimal(0));
      const template = group[0];
      results.push({
        horizonDays: template.horizonDays,
        currencyCode: template.currencyCode!,
        sampleCount: samples.length,
        coverage: samples.length ? samples.reduce((sum, sample) => sum + sample.coverage, 0) / samples.length : null,
        actualRevenueTotal: actualTotal.toFixed(4),
        wape: samples.length < 4 ? null : actualTotal.isZero() ? null : forecastError.div(actualTotal).mul(100).toNumber(),
        bias: samples.length < 4 ? null : actualTotal.isZero() ? null : signedError.div(actualTotal).mul(100).toNumber(),
        baselineWape: samples.length < 4 || samples.some((sample) => sample.baseline === null) || actualTotal.isZero()
          ? null
          : baselineError.div(actualTotal).mul(100).toNumber(),
        status: actualTotal.isZero() ? 'ZERO_ACTUALS' as const : samples.length < 4 ? 'INSUFFICIENT_HISTORY' as const : 'READY' as const,
      });
    }
    return results;
  }

  async getForecastHistory(tenantId: string, limit = 20): Promise<ForecastHistoryRecord[]> {
    const snapshots = await this.prisma.forecastSnapshot.findMany({
      where: { tenantId },
      orderBy: { capturedAt: 'desc' },
      take: Math.min(Math.max(limit, 1), 100),
      include: { entries: { orderBy: { dealTitle: 'asc' } } },
    });
    const tenant = await this.prisma.tenant.findUnique({ where: { id: tenantId }, select: { reportingTimezone: true } });
    const timezone = tenant?.reportingTimezone ?? 'UTC';
    const closedSnapshots = snapshots.filter((snapshot) => snapshot.periodEnd <= new Date());
    const actualsByMonth = closedSnapshots.length
      ? await this.getWonActualsByLocalMonth(
          tenantId,
          timezone,
          new Date(Math.min(...closedSnapshots.map((snapshot) => snapshot.periodStart.getTime()))),
          new Date(Math.max(...closedSnapshots.map((snapshot) => snapshot.periodEnd.getTime()))),
        )
      : new Map<string, Prisma.Decimal>();
    const now = new Date();
    const results: ForecastHistoryRecord[] = [];

    for (const snapshot of snapshots) {
      const previous = snapshots.find((candidate) =>
        candidate.horizonDays === snapshot.horizonDays
        && candidate.currencyCode === snapshot.currencyCode
        && candidate.periodStart.getTime() === snapshot.periodStart.getTime()
        && candidate.periodEnd.getTime() === snapshot.periodEnd.getTime()
        && candidate.capturedAt < snapshot.capturedAt,
      );
      const previousEntries = new Map((previous?.entries ?? []).map((entry) => [entry.dealId, entry]));
      const currentEntries = new Map(snapshot.entries.map((entry) => [entry.dealId, entry]));
      const movements: Array<{ dealId: string; title: string; change: string; weightedDelta: string | null }> = [];
      for (const entry of snapshot.entries) {
        const old = previousEntries.get(entry.dealId);
        if (!old) {
          movements.push({ dealId: entry.dealId, title: entry.dealTitle, change: 'ADDED', weightedDelta: entry.weightedAmount?.toFixed(4) ?? null });
          continue;
        }
        const reasons: string[] = [];
        if (!old.amount.equals(entry.amount)) reasons.push('AMOUNT_CHANGED');
        if (old.stageProbability?.toString() !== entry.stageProbability?.toString()) reasons.push('PROBABILITY_CHANGED');
        if (old.forecastCategory !== entry.forecastCategory) reasons.push('CATEGORY_CHANGED');
        if (old.expectedCloseAt?.getTime() !== entry.expectedCloseAt?.getTime()) reasons.push('CLOSE_DATE_CHANGED');
        if (reasons.length) {
          const before = old.weightedAmount ?? new Prisma.Decimal(0);
          const after = entry.weightedAmount ?? new Prisma.Decimal(0);
          movements.push({ dealId: entry.dealId, title: entry.dealTitle, change: reasons.join(','), weightedDelta: after.minus(before).toFixed(4) });
        }
      }
      for (const old of previous?.entries ?? []) {
        if (!currentEntries.has(old.dealId)) {
          movements.push({ dealId: old.dealId, title: old.dealTitle, change: 'REMOVED', weightedDelta: old.weightedAmount ? old.weightedAmount.negated().toFixed(4) : null });
        }
      }
      const parts = localDateParts(snapshot.periodStart, timezone);
      const monthKey = `${snapshot.currencyCode}:${parts.year}-${String(parts.month).padStart(2, '0')}`;
      const actualValue = snapshot.periodEnd <= now
        ? actualsByMonth.get(monthKey) ?? new Prisma.Decimal(0)
        : null;
      results.push({
        id: snapshot.id,
        capturedAt: snapshot.capturedAt,
        timezone,
        periodStart: snapshot.periodStart,
        periodEnd: snapshot.periodEnd,
        horizonDays: snapshot.horizonDays,
        currencyCode: snapshot.currencyCode!,
        totalOpenValue: snapshot.totalOpenValue.toFixed(4),
        weightedValue: snapshot.weightedValue.toFixed(4),
        baselineValue: money(snapshot.baselineValue),
        inputCoverage: snapshot.inputCoverage.toNumber(),
        missingExpectedCloseCount: snapshot.missingExpectedCloseCount,
        missingStageProbabilityCount: snapshot.missingStageProbabilityCount,
        actualValue: actualValue ? money(actualValue) : null,
        movements,
        entries: snapshot.entries.map((entry) => ({
          dealId: entry.dealId,
          title: entry.dealTitle,
          amount: entry.amount.toFixed(4),
          stageProbability: entry.stageProbability?.toFixed(4) ?? null,
          weightedAmount: entry.weightedAmount?.toFixed(4) ?? null,
          category: entry.forecastCategory,
          expectedCloseAt: entry.expectedCloseAt,
        })),
      });
    }
    return results;
  }

  async exportForecastHistoryCsv(tenantId: string, limit = 100): Promise<string> {
    const snapshots = await this.getForecastHistory(tenantId, limit);
    const quote = (value: string | null) => `"${(value ?? '').replaceAll('"', '""')}"`;
    return [
      'Snapshot ID,Captured At,Horizon Days,Target Period Start,Target Period End,Currency,Scope,Weighted Forecast,Actual Won Revenue,Absolute Error,Signed Error,WAPE,Bias,Run Rate Baseline,Input Coverage,Snapshot Sample Count,Contribution Count,Definition',
      ...snapshots.map((snapshot) => {
        const forecast = new Prisma.Decimal(snapshot.weightedValue);
        const actual = snapshot.actualValue === null ? null : new Prisma.Decimal(snapshot.actualValue);
        const error = actual === null ? null : forecast.minus(actual);
        const wape = actual === null || actual.isZero() ? null : error!.abs().div(actual).mul(100).toFixed(4);
        const bias = actual === null || actual.isZero() ? null : error!.div(actual).mul(100).toFixed(4);
        return [
          snapshot.id, snapshot.capturedAt.toISOString(), String(snapshot.horizonDays),
          snapshot.periodStart.toISOString(), snapshot.periodEnd.toISOString(), snapshot.currencyCode,
          'TENANT', snapshot.weightedValue, snapshot.actualValue, error?.abs().toFixed(4) ?? null,
          error?.toFixed(4) ?? null, wape, bias, snapshot.baselineValue,
          String(snapshot.inputCoverage), '1', String(snapshot.entries.length),
          'Forecast captured from open opportunities by expected-close month; WAPE and bias are unavailable when actual revenue is zero.',
        ].map(quote).join(',');
      }),
    ].join('\n');
  }

  async getForecast(tenantId: string, months = 3): Promise<Array<{
    month: string;
    timezone: string;
    status: 'NO_OPPORTUNITIES' | 'READY' | 'PARTIAL_DATA' | 'EXCLUDED_DATA';
    currencyCode: string | null;
    pipeline: string | null;
    bestCase: string | null;
    commit: string | null;
    weighted: string | null;
    actual: string | null;
    excludedCount: number;
    missingExpectedCloseCount: number;
    missingCurrencyCount: number;
    contributions: Array<{ dealId: string; title: string; amount: string; probability: string | null; stageName: string | null; category: string }>;
  }>> {
    const tenant = await this.prisma.tenant.findUnique({ where: { id: tenantId }, select: { reportingTimezone: true } });
    const now = new Date();
    const timezone = tenant?.reportingTimezone ?? 'UTC';
    const localToday = localDateParts(now, timezone);
    const periods = Array.from({ length: months }, (_, index) => {
      const start = zonedMidnight(localToday.year, localToday.month + index, 1, timezone);
      const end = zonedMidnight(localToday.year, localToday.month + index + 1, 1, timezone);
      const expectedDateStart = new Date(Date.UTC(localToday.year, localToday.month - 1 + index, 1));
      const expectedDateEnd = new Date(Date.UTC(localToday.year, localToday.month + index, 1));
      return { start, end, expectedDateStart, expectedDateEnd };
    });
    const [missingCloseGroups, missingCurrencyGroups] = await Promise.all([
      this.prisma.deal.groupBy({
        by: ['currencyCode'],
        where: { tenantId, status: { in: OPEN_STATUSES }, expectedCloseAt: null },
        _count: { _all: true },
      }),
      this.prisma.deal.groupBy({
        by: ['currencyCode'],
        where: { tenantId, status: { in: OPEN_STATUSES }, currencyCode: null },
        _count: { _all: true },
      }),
    ]);
    const result: Array<{
      month: string;
      timezone: string;
      status: 'NO_OPPORTUNITIES' | 'READY' | 'PARTIAL_DATA' | 'EXCLUDED_DATA';
      currencyCode: string | null;
      pipeline: string | null;
      bestCase: string | null;
      commit: string | null;
      weighted: string | null;
      actual: string | null;
      excludedCount: number;
      missingExpectedCloseCount: number;
      missingCurrencyCount: number;
      contributions: Array<{ dealId: string; title: string; amount: string; probability: string | null; stageName: string | null; category: string }>;
    }> = [];

    for (const period of periods) {
      const deals = await this.prisma.deal.findMany({
        where: { tenantId, status: { in: OPEN_STATUSES }, expectedCloseAt: { gte: period.expectedDateStart, lt: period.expectedDateEnd } },
        select: {
          id: true, title: true, value: true, currencyCode: true, forecastCategory: true,
          pipelineStage: { select: { name: true, winProbability: true, winProbabilityConfigured: true } },
        },
      });
      const actualGroups = await this.prisma.dealOutcomeEvent.groupBy({
        by: ['currencyCode'],
        where: { tenantId, toStatus: DealStatus.WON, occurredAt: { gte: period.start, lt: period.end } },
        _sum: { outcomeAmount: true },
      });
      const currencies = new Set<string | null>([
        ...deals.map((deal) => deal.currencyCode),
        ...actualGroups.map((group) => group.currencyCode),
        ...missingCloseGroups.map((group) => group.currencyCode),
        ...missingCurrencyGroups.map((group) => group.currencyCode),
      ]);
      if (!currencies.size) currencies.add(null);

      for (const currencyCode of currencies) {
        const scopedDeals = deals.filter((deal) => deal.currencyCode === currencyCode);
        const currencyResolvedDeals = scopedDeals.filter((deal) => currencyCode !== null);
        const weightedDeals = currencyResolvedDeals.filter((deal) => deal.pipelineStage?.winProbabilityConfigured);
        const sum = (selector: (deal: (typeof deals)[number]) => boolean) => currencyResolvedDeals.reduce((total, deal) => selector(deal) ? total.plus(deal.value) : total, new Prisma.Decimal(0));
        const weighted = weightedDeals.reduce((total, deal) => total.plus(deal.value.mul(deal.pipelineStage!.winProbability)), new Prisma.Decimal(0));
        const actual = actualGroups.find((group) => group.currencyCode === currencyCode)?._sum.outcomeAmount;
        const missingExpectedCloseCount = missingCloseGroups.find((group) => group.currencyCode === currencyCode)?._count._all ?? 0;
        const missingCurrencyCount = missingCurrencyGroups.find((group) => group.currencyCode === null)?._count._all ?? 0;
        const excludedCount = scopedDeals.length - weightedDeals.length;
        const hasExcludedInputs = excludedCount > 0 || missingExpectedCloseCount > 0 || missingCurrencyCount > 0;
        result.push({
          month: period.start.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric', timeZone: timezone }),
          timezone,
          status: scopedDeals.length === 0
            ? hasExcludedInputs ? 'EXCLUDED_DATA' : 'NO_OPPORTUNITIES'
            : weightedDeals.length === 0
              ? 'EXCLUDED_DATA'
              : weightedDeals.length < scopedDeals.length || hasExcludedInputs
                ? 'PARTIAL_DATA'
                : 'READY',
          currencyCode,
          pipeline: currencyCode ? money(sum(() => true)) : null,
          bestCase: currencyCode ? money(sum((deal) => deal.forecastCategory === 'BEST_CASE' || deal.forecastCategory === 'COMMIT')) : null,
          commit: currencyCode ? money(sum((deal) => deal.forecastCategory === 'COMMIT')) : null,
          weighted: currencyCode && weightedDeals.length > 0
            ? money(weighted)
            : currencyCode && scopedDeals.length === 0 && !hasExcludedInputs
              ? money(0)
              : null,
          actual: currencyCode && period.start <= now ? money(actual ?? new Prisma.Decimal(0)) : null,
          excludedCount,
          missingExpectedCloseCount,
          missingCurrencyCount,
          contributions: scopedDeals.map((deal) => ({
            dealId: deal.id,
            title: deal.title,
            amount: deal.value.toFixed(4),
            probability: deal.pipelineStage?.winProbabilityConfigured ? deal.pipelineStage.winProbability.toFixed(4) : null,
            stageName: deal.pipelineStage?.name ?? null,
            category: deal.forecastCategory,
          })),
        });
      }
    }
    return result;
  }
}
