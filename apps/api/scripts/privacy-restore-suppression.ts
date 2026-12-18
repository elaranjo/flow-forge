import 'dotenv/config';
import { Prisma, PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { chmod, mkdir } from 'node:fs/promises';
import {
  createPrivacyRestoreSuppressionManifest,
  decryptPrivacyRestoreSuppressionManifest,
  encryptPrivacyRestoreSuppressionManifest,
  PrivacyRestoreRetentionHold,
  PrivacyRestoreSuppressionRecord,
} from '../src/modules/privacy/privacy-restore-suppression';
import { anonymizationData } from '../src/modules/privacy/privacy-erasure.service';
import { buildPrivacyExportModelPlan, getPrivacyDeletionDependentPlans, getPrivacyExportModelNames } from '../src/modules/privacy/privacy-export-scope';

const CONFIRM_ISOLATED_RESTORE = 'YES_I_AM_TARGETING_AN_ISOLATED_RESTORE';
const PROTECTED_SOURCES = new Set(['PrivacyErasureRequest', 'PrivacyErasureSource']);

type Source = PrivacyRestoreSuppressionRecord['sources'][number];
type PlannedSource = { record: PrivacyRestoreSuppressionRecord; source: Source };
type Delegate = {
  count(args: { where: Record<string, unknown> }): Promise<number>;
  deleteMany(args: { where: Record<string, unknown> }): Promise<{ count: number }>;
  findMany(args: { where: Record<string, unknown>; select: Record<string, true> }): Promise<Array<{ id: string; [field: string]: unknown }>>;
  updateMany(args: { where: Record<string, unknown>; data: Record<string, unknown> }): Promise<{ count: number }>;
};

function usage(): never {
  throw new Error('Usage: ts-node scripts/privacy-restore-suppression.ts --export <encrypted-manifest> | --dry-run <encrypted-manifest> | --apply <encrypted-manifest>');
}

function requiredEnvironment(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`${name} is required.`);
  return value;
}

function assertIsolatedRestoreDatabaseUrl(databaseUrl: string): void {
  let parsed: URL;
  try {
    parsed = new URL(databaseUrl);
  } catch {
    throw new Error('DATABASE_URL must be a PostgreSQL URL for an explicitly isolated restore target.');
  }
  const target = `${parsed.hostname} ${decodeURIComponent(parsed.pathname)}`;
  if (!/(restore|recovery|disposable)/i.test(target)) {
    throw new Error('The database host or name must identify an isolated restore/recovery/disposable target before suppression writes are allowed.');
  }
}

function parseArgs(args: string[]): { mode: 'export' | 'dry-run' | 'apply'; path: string } {
  if (args.length !== 2) return usage();
  const [flag, path] = args;
  if (!(flag === '--export' || flag === '--dry-run' || flag === '--apply') || !path) return usage();
  return { mode: flag.slice(2) as 'export' | 'dry-run' | 'apply', path: resolve(path) };
}

function modelDelegate(client: unknown, sourceKey: string): Delegate {
  if (!getPrivacyExportModelNames().includes(sourceKey) || PROTECTED_SOURCES.has(sourceKey)) {
    throw new Error(`Manifest includes an unsupported source: ${sourceKey}`);
  }
  const name = `${sourceKey[0].toLowerCase()}${sourceKey.slice(1)}`;
  const delegate = (client as Record<string, Delegate | undefined>)[name];
  if (!delegate?.count || !delegate.deleteMany || !delegate.findMany || !delegate.updateMany) {
    throw new Error(`Prisma delegate for ${sourceKey} is unavailable.`);
  }
  return delegate;
}

function assertAllowedSource(sourceKey: string): void {
  if (!getPrivacyExportModelNames().includes(sourceKey) || PROTECTED_SOURCES.has(sourceKey)) {
    throw new Error(`Manifest includes an unsupported source: ${sourceKey}`);
  }
}

function whereFor(record: PrivacyRestoreSuppressionRecord, sourceKey: string): Record<string, unknown> {
  const plan = buildPrivacyExportModelPlan(sourceKey, {
    scope: record.scope,
    tenantId: record.tenantId,
    subjectUserId: record.subjectUserId,
  });
  if (!plan.included || !plan.where) throw new Error(`No verified tenant scope for source ${sourceKey}.`);
  return plan.where;
}

function plannedSources(records: PrivacyRestoreSuppressionRecord[]): PlannedSource[] {
  const unique = new Map<string, PlannedSource>();
  for (const record of records) {
    for (const source of record.sources) {
      assertAllowedSource(source.sourceKey);
      const key = JSON.stringify([record.tenantId, record.scope, record.subjectUserId, source.sourceKey, source.action]);
      if (!unique.has(key)) unique.set(key, { record, source });
    }
  }
  return [...unique.values()];
}

function valuesEqual(actual: unknown, expected: unknown): boolean {
  const normalizedExpected = expected === Prisma.DbNull ? null : expected;
  return JSON.stringify(actual) === JSON.stringify(normalizedExpected);
}

async function exportManifest(prisma: PrismaClient, path: string, key: string): Promise<void> {
  const requests = await prisma.privacyErasureRequest.findMany({
    where: {
      status: { in: ['COMPLETED', 'PARTIAL'] },
      retentionPolicyVersion: { not: null },
      retentionPolicyApprovalReference: { not: null },
    },
    select: {
      protocol: true,
      tenantId: true,
      subjectUserId: true,
      scope: true,
      retentionPolicyVersion: true,
      retentionPolicyApprovalReference: true,
      sources: {
        where: { status: 'COMPLETED', action: { in: ['DELETE', 'ANONYMIZE'] } },
        select: { sourceKey: true, action: true },
        orderBy: { sourceKey: 'asc' },
      },
    },
    orderBy: { requestedAt: 'asc' },
  });
  const records: PrivacyRestoreSuppressionRecord[] = requests
    .filter((request) => request.sources.length > 0)
    .map((request) => ({
      protocol: request.protocol,
      tenantId: request.tenantId,
      subjectUserId: request.subjectUserId,
      scope: request.scope,
      retentionPolicyVersion: request.retentionPolicyVersion!,
      retentionPolicyApprovalReference: request.retentionPolicyApprovalReference!,
      sources: request.sources.map((source) => ({ sourceKey: source.sourceKey, action: source.action as 'DELETE' | 'ANONYMIZE' })),
    }));
  const activeHoldRequests = await prisma.privacyErasureRequest.findMany({
    where: {
      status: 'AWAITING_APPROVAL',
      retentionPolicyVersion: { not: null },
      retentionPolicyApprovalReference: { not: null },
      sources: { some: { status: 'RETENTION_HOLD', exceptionDueAt: { gt: new Date() } } },
    },
    select: {
      protocol: true,
      tenantId: true,
      requesterUserId: true,
      subjectUserId: true,
      scope: true,
      identityMethod: true,
      identityVerifiedAt: true,
      requestedAt: true,
      retentionPolicyVersion: true,
      retentionPolicyApprovalReference: true,
      sources: {
        where: { status: 'RETENTION_HOLD', exceptionDueAt: { gt: new Date() } },
        select: {
          sourceKey: true, action: true, reasonCode: true, exceptionOwner: true,
          exceptionDueAt: true, evidenceReference: true,
        },
        orderBy: { sourceKey: 'asc' },
      },
    },
    orderBy: { requestedAt: 'asc' },
  });
  const activeRetentionHolds: PrivacyRestoreRetentionHold[] = activeHoldRequests.flatMap((request) =>
    request.sources.map((source) => ({
      protocol: request.protocol,
      idempotencyKey: `restore-suppression:${request.protocol}`,
      tenantId: request.tenantId,
      requesterUserId: request.requesterUserId,
      subjectUserId: request.subjectUserId,
      scope: request.scope,
      identityMethod: request.identityMethod,
      identityVerifiedAt: request.identityVerifiedAt.toISOString(),
      requestedAt: request.requestedAt.toISOString(),
      retentionPolicyVersion: request.retentionPolicyVersion!,
      retentionPolicyApprovalReference: request.retentionPolicyApprovalReference!,
      sourceKey: source.sourceKey,
      action: source.action,
      reasonCode: source.reasonCode ?? 'RESTORED_ACTIVE_RETENTION_HOLD',
      exceptionOwner: source.exceptionOwner ?? 'REVIEW_REQUIRED',
      exceptionDueAt: source.exceptionDueAt!.toISOString(),
      evidenceReference: source.evidenceReference ?? 'restored-active-retention-hold',
    })),
  );
  const manifest = createPrivacyRestoreSuppressionManifest(records, new Date().toISOString(), activeRetentionHolds);
  const encrypted = encryptPrivacyRestoreSuppressionManifest(manifest, key);
  await mkdir(dirname(path), { recursive: true, mode: 0o700 });
  await writeFile(path, `${encrypted}\n`, { flag: 'wx', mode: 0o600 });
  await chmod(path, 0o600);
  process.stdout.write(JSON.stringify({ outcome: 'exported', requests: records.length, sources: plannedSources(records).length, activeRetentionHolds: activeRetentionHolds.length, encryptedPath: path }) + '\n');
}

async function countTargets(client: unknown, plans: PlannedSource[]): Promise<Map<string, number>> {
  const totals = new Map<string, number>();
  for (const { record, source } of plans) {
    const delegate = modelDelegate(client, source.sourceKey);
    const count = await delegate.count({ where: whereFor(record, source.sourceKey) });
    const key = `${source.sourceKey}:${source.action}`;
    totals.set(key, (totals.get(key) ?? 0) + count);
  }
  return totals;
}

async function applySuppressions(prisma: PrismaClient, records: PrivacyRestoreSuppressionRecord[]): Promise<Map<string, number>> {
  const plans = plannedSources(records);
  return prisma.$transaction(async (transaction) => {
    const client = transaction as unknown;
    const totals = new Map<string, number>();
    let pending = plans;
    for (let pass = 0; pending.length > 0 && pass <= plans.length; pass += 1) {
      const retry: PlannedSource[] = [];
      let madeProgress = false;
      for (const { record, source } of pending) {
        const delegate = modelDelegate(client, source.sourceKey);
        const where = whereFor(record, source.sourceKey);
        const totalKey = `${source.sourceKey}:${source.action}`;
        if (source.action === 'DELETE') {
          const dependents = getPrivacyDeletionDependentPlans(source.sourceKey, where);
          let blocked = false;
          for (const dependent of dependents) {
            const dependentDelegate = modelDelegate(client, dependent.model);
            if (await dependentDelegate.count({ where: dependent.where }) > 0) blocked = true;
          }
          if (blocked) {
            retry.push({ record, source });
            continue;
          }
          const { count } = await delegate.deleteMany({ where });
          if (await delegate.count({ where }) !== 0) {
            throw new Error(`Delete suppression verification failed for ${source.sourceKey}; restored database must remain isolated.`);
          }
          totals.set(totalKey, (totals.get(totalKey) ?? 0) + count);
          madeProgress = true;
          continue;
        }

        const rows = await delegate.findMany({ where, select: { id: true } });
        const expectedById = new Map<string, Record<string, unknown>>();
        for (const row of rows) {
          const data = anonymizationData(source.sourceKey, record.tenantId, row.id);
          if (!data) throw new Error(`No approved anonymization handler for source ${source.sourceKey}.`);
          expectedById.set(row.id, data);
          const { count } = await delegate.updateMany({ where: { AND: [where, { id: row.id }] }, data });
          totals.set(totalKey, (totals.get(totalKey) ?? 0) + count);
        }
        const expectedFields = [...new Set([...expectedById.values()].flatMap((data) => Object.keys(data)))];
        const actualRows = await delegate.findMany({
          where,
          select: Object.fromEntries(['id', ...expectedFields].map((field) => [field, true])) as Record<string, true>,
        });
        for (const actual of actualRows) {
          const expected = expectedById.get(actual.id);
          if (!expected || Object.entries(expected).some(([field, value]) => !valuesEqual(actual[field], value))) {
            throw new Error(`Anonymization suppression verification failed for ${source.sourceKey}; restored database must remain isolated.`);
          }
        }
        if (actualRows.length !== expectedById.size) {
          throw new Error(`Anonymization suppression row-count verification failed for ${source.sourceKey}; restored database must remain isolated.`);
        }
        totals.set(`${source.sourceKey}:ANONYMIZE_VERIFIED`, actualRows.length);
        if (rows.length > 0) madeProgress = true;
      }
      if (retry.length > 0 && !madeProgress) {
        throw new Error('Suppression could not be fully reapplied; dependent rows remain or are absent from the manifest. Restored database must remain isolated.');
      }
      pending = retry;
    }
    if (pending.length > 0) throw new Error('Suppression reapplication exceeded its dependency passes. Restored database must remain isolated.');
    return totals;
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable, timeout: 120_000 });
}

async function replayActiveRetentionHolds(prisma: PrismaClient, holds: PrivacyRestoreRetentionHold[]): Promise<void> {
  await prisma.$transaction(async (transaction) => {
    for (const hold of holds) {
      assertAllowedSource(hold.sourceKey);
      const existing = await transaction.privacyErasureRequest.findUnique({
        where: { protocol: hold.protocol },
        select: { tenantId: true, requesterUserId: true, scope: true, subjectUserId: true },
      });
      if (existing && (existing.tenantId !== hold.tenantId || existing.requesterUserId !== hold.requesterUserId
        || existing.scope !== hold.scope || existing.subjectUserId !== hold.subjectUserId)) {
        throw new Error('A retention hold protocol conflicts with another restored tenant or subject; restored database must remain isolated.');
      }
      const request = await transaction.privacyErasureRequest.upsert({
        where: { protocol: hold.protocol },
        create: {
          protocol: hold.protocol,
          idempotencyKey: hold.idempotencyKey,
          tenantId: hold.tenantId,
          requesterUserId: hold.requesterUserId,
          subjectUserId: hold.subjectUserId,
          scope: hold.scope,
          status: 'AWAITING_APPROVAL',
          identityMethod: hold.identityMethod,
          identityVerifiedAt: new Date(hold.identityVerifiedAt),
          impactPreview: Prisma.JsonNull,
          retentionPolicyVersion: hold.retentionPolicyVersion,
          retentionPolicyApprovalReference: hold.retentionPolicyApprovalReference,
          requestedAt: new Date(hold.requestedAt),
        },
        update: {
          idempotencyKey: hold.idempotencyKey,
          status: 'AWAITING_APPROVAL',
          approvedByUserId: null,
          approvedAt: null,
          rejectedAt: null,
          rejectionReason: null,
          processingStartedAt: null,
          completedAt: null,
          retentionPolicyVersion: hold.retentionPolicyVersion,
          retentionPolicyApprovalReference: hold.retentionPolicyApprovalReference,
        },
        select: { id: true },
      });
      await transaction.privacyErasureSource.upsert({
        where: { requestId_sourceKey: { requestId: request.id, sourceKey: hold.sourceKey } },
        create: {
          requestId: request.id,
          sourceKey: hold.sourceKey,
          action: hold.action,
          status: 'RETENTION_HOLD',
          reasonCode: hold.reasonCode,
          exceptionOwner: hold.exceptionOwner,
          exceptionDueAt: new Date(hold.exceptionDueAt),
          evidenceReference: hold.evidenceReference,
        },
        update: {
          action: hold.action,
          status: 'RETENTION_HOLD',
          reasonCode: hold.reasonCode,
          exceptionOwner: hold.exceptionOwner,
          exceptionDueAt: new Date(hold.exceptionDueAt),
          evidenceReference: hold.evidenceReference,
          completedAt: null,
        },
      });
    }
  }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable, timeout: 60_000 });
}

function isCoveredByActiveHold(plan: PlannedSource, holds: PrivacyRestoreRetentionHold[]): boolean {
  return holds.some((hold) => hold.tenantId === plan.record.tenantId
    && hold.sourceKey === plan.source.sourceKey
    && (hold.scope === 'TENANT' || (plan.record.scope === 'SELF' && hold.subjectUserId === plan.record.subjectUserId)));
}

function printTotals(outcome: string, totals: Map<string, number>): void {
  process.stdout.write(JSON.stringify({ outcome, countsBySourceAndAction: Object.fromEntries([...totals.entries()].sort()) }) + '\n');
}

async function main(): Promise<void> {
  const { mode, path } = parseArgs(process.argv.slice(2));
  const databaseUrl = requiredEnvironment('DATABASE_URL');
  const key = requiredEnvironment('PRIVACY_RESTORE_SUPPRESSION_KEY');
  if (mode === 'apply' && process.env.PRIVACY_RESTORE_TARGET_CONFIRMATION !== CONFIRM_ISOLATED_RESTORE) {
    throw new Error(`Apply requires PRIVACY_RESTORE_TARGET_CONFIRMATION=${CONFIRM_ISOLATED_RESTORE}; run only against an isolated restored database.`);
  }
  if (mode === 'apply') assertIsolatedRestoreDatabaseUrl(databaseUrl);

  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: databaseUrl }) });
  try {
    if (mode === 'export') {
      await exportManifest(prisma, path, key);
      return;
    }
    const manifest = decryptPrivacyRestoreSuppressionManifest(await readFile(path, 'utf8'), key);
    const plans = plannedSources(manifest.records);
    const heldPlanCount = plans.filter((plan) => isCoveredByActiveHold(plan, manifest.activeRetentionHolds)).length;
    const applicableRecords = manifest.records.map((record) => ({
      ...record,
      sources: record.sources.filter((source) => !isCoveredByActiveHold({ record, source }, manifest.activeRetentionHolds)),
    })).filter((record) => record.sources.length > 0);
    const applicablePlans = plannedSources(applicableRecords);
    if (mode === 'dry-run') {
      const totals = await countTargets(prisma, applicablePlans);
      process.stdout.write(JSON.stringify({ outcome: 'dry-run-no-changes', countsBySourceAndAction: Object.fromEntries([...totals.entries()].sort()), activeRetentionHoldsToReapply: manifest.activeRetentionHolds.length, suppressionsHeldBack: heldPlanCount }) + '\n');
      return;
    }
    await replayActiveRetentionHolds(prisma, manifest.activeRetentionHolds);
    const totals = await applySuppressions(prisma, applicableRecords);
    process.stdout.write(JSON.stringify({ outcome: 'reapplied', countsBySourceAndAction: Object.fromEntries([...totals.entries()].sort()), activeRetentionHoldsReapplied: manifest.activeRetentionHolds.length, suppressionsHeldBack: heldPlanCount }) + '\n');
  } finally {
    await prisma.$disconnect();
  }
}

void main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : 'Unknown failure';
  process.stderr.write(`Privacy restore suppression stopped: ${message}\n`);
  process.exitCode = 1;
});
