import { ForbiddenException, Injectable, Logger, NotFoundException, OnModuleInit, PayloadTooLargeException, UnauthorizedException } from '@nestjs/common';
import { AuditLogSeverity, PrivacyRequestScope, Prisma } from '@prisma/client';
import { Cron, CronExpression } from '@nestjs/schedule';
import { gzipSync, gunzipSync } from 'node:zlib';
import { createHash, randomBytes } from 'node:crypto';
import { PrismaService } from '../../prisma/prisma.service';
import { EncryptionService } from '../security/encryption.service';
import { buildPrivacyExportModelPlan, getPrivacyExportModelNames } from './privacy-export-scope';

const MAX_EXPORT_ROWS = 10_000;
const MAX_ARTIFACT_BYTES = 20 * 1024 * 1024;
const ARTIFACT_TTL_MS = 24 * 60 * 60 * 1000;
const PROCESSING_LEASE_MS = 5 * 60 * 1000;
const MODEL_QUERY_LIMIT = MAX_EXPORT_ROWS + 1;

type ExportRow = Record<string, unknown>;

function normalizeJsonValue(value: unknown): unknown {
  if (typeof value === 'bigint') return value.toString();
  if (value instanceof Date) return value.toISOString();
  if (Array.isArray(value)) return value.map(normalizeJsonValue);
  if (value && typeof value === 'object') {
    if ('toJSON' in value && typeof value.toJSON === 'function') return normalizeJsonValue(value.toJSON());
    return Object.fromEntries(Object.entries(value).map(([key, child]) => [key, normalizeJsonValue(child)]));
  }
  return value;
}

export interface PrivacyExportRequester {
  id: string;
  tenantId: string;
  role: string;
}

@Injectable()
export class PrivacyExportService implements OnModuleInit {
  private readonly logger = new Logger(PrivacyExportService.name);
  private processing = false;

  constructor(private readonly prisma: PrismaService, private readonly encryption: EncryptionService) {}

  onModuleInit(): void {
    void this.processQueuedRequests();
  }

  @Cron(CronExpression.EVERY_MINUTE)
  async runExportQueue(): Promise<void> {
    await this.processQueuedRequests();
  }

  async createRequest(requester: PrivacyExportRequester, scope: PrivacyRequestScope) {
    if (!requester.id || !requester.tenantId) {
      throw new UnauthorizedException('A sessão não contém uma identidade e um tenant válidos.');
    }
    const account = await this.prisma.user.findFirst({
      where: { id: requester.id, tenantId: requester.tenantId },
      select: { id: true, tenantId: true, role: true, emailVerified: true },
    });
    if (!account?.emailVerified) {
      throw new ForbiddenException('Confirme o e-mail da conta antes de solicitar uma exportação.');
    }
    if (scope === PrivacyRequestScope.TENANT && account.role !== 'ADMIN') {
      throw new ForbiddenException('Somente um administrador pode solicitar a exportação do tenant.');
    }

    const protocol = `FF-PRIV-${randomBytes(6).toString('hex').toUpperCase()}`;
    const subjectUserId = scope === PrivacyRequestScope.SELF ? account.id : null;
    const identityMethod = 'AUTHENTICATED_VERIFIED_EMAIL';

    return this.prisma.$transaction(async (transaction) => {
      const created = await transaction.privacyExportRequest.create({
        data: {
          protocol,
          tenantId: account.tenantId,
          requesterUserId: account.id,
          subjectUserId,
          scope,
          status: 'QUEUED',
          identityMethod,
          identityVerifiedAt: new Date(),
        },
        select: { id: true, protocol: true, scope: true, status: true, requestedAt: true },
      });
      await transaction.auditLog.create({
        data: {
          tenantId: account.tenantId,
          userId: account.id,
          action: 'privacy.export.requested',
          entityType: 'PrivacyExportRequest',
          entityId: created.id,
          severity: AuditLogSeverity.INFO,
          metadata: { protocol: created.protocol, scope, identityMethod } as Prisma.InputJsonValue,
          gdprRelevant: true,
        },
      });
      return created;
    });
  }

  async listOwnRequests(requester: PrivacyExportRequester) {
    if (!requester.id || !requester.tenantId) {
      throw new UnauthorizedException('A sessão não contém uma identidade e um tenant válidos.');
    }
    return this.prisma.privacyExportRequest.findMany({
      where: { tenantId: requester.tenantId, requesterUserId: requester.id },
      orderBy: { requestedAt: 'desc' },
      select: { protocol: true, scope: true, status: true, requestedAt: true, updatedAt: true, processedAt: true, artifactExpiresAt: true, artifactSizeBytes: true },
    });
  }

  async processQueuedRequests(): Promise<void> {
    if (this.processing) return;
    this.processing = true;
    try {
      await this.purgeExpiredArtifacts();
      for (let count = 0; count < 5; count += 1) {
        const now = new Date();
        const candidate = await this.prisma.privacyExportRequest.findFirst({
          where: { OR: [{ status: 'QUEUED' }, { status: 'PROCESSING', processingLeaseUntil: { lt: now } }] },
          orderBy: { requestedAt: 'asc' },
          select: { id: true },
        });
        if (!candidate) break;
        const claimed = await this.prisma.privacyExportRequest.updateMany({
          where: { id: candidate.id, OR: [{ status: 'QUEUED' }, { status: 'PROCESSING', processingLeaseUntil: { lt: now } }] },
          data: { status: 'PROCESSING', processingLeaseUntil: new Date(now.getTime() + PROCESSING_LEASE_MS), lastErrorCode: null },
        });
        if (claimed.count !== 1) continue;
        await this.buildArtifact(candidate.id);
      }
    } catch (error) {
      this.logger.error('Privacy export queue processing failed', error instanceof Error ? error.stack : undefined);
    } finally {
      this.processing = false;
    }
  }

  private async buildArtifact(requestId: string): Promise<void> {
    const request = await this.prisma.privacyExportRequest.findUnique({ where: { id: requestId } });
    if (!request || request.status !== 'PROCESSING') return;
    try {
      const sources: Array<{ model: string; rowCount: number; fields: string[] }> = [];
      const exclusions: Array<{ model: string; reason: string; fields?: string[] }> = [];
      const data: Record<string, ExportRow[]> = {};
      let totalRows = 0;
      let hasUnresolvedScopeExclusions = false;

      for (const modelName of getPrivacyExportModelNames()) {
        const plan = buildPrivacyExportModelPlan(modelName, {
          scope: request.scope,
          tenantId: request.tenantId,
          subjectUserId: request.subjectUserId,
        });
        if (!plan.included || !plan.where || !plan.select) {
          exclusions.push({ model: modelName, reason: plan.excludedReason ?? 'SCOPE_REJECTED' });
          if (plan.excludedReason !== 'GLOBAL_SCOPE') hasUnresolvedScopeExclusions = true;
          continue;
        }
        const delegateName = `${modelName[0].toLowerCase()}${modelName.slice(1)}`;
        const delegate = (this.prisma as unknown as Record<string, { findMany: (args: unknown) => Promise<ExportRow[]> }>)[delegateName];
        if (!delegate || typeof delegate.findMany !== 'function') {
          exclusions.push({ model: modelName, reason: 'NO_RUNTIME_DELEGATE' });
          hasUnresolvedScopeExclusions = true;
          continue;
        }
        const rows = await delegate.findMany({ where: plan.where, select: plan.select, take: Math.min(MODEL_QUERY_LIMIT, MAX_EXPORT_ROWS - totalRows + 1) });
        if (totalRows + rows.length > MAX_EXPORT_ROWS) throw new PayloadTooLargeException('EXPORT_ROW_LIMIT_EXCEEDED');
        totalRows += rows.length;
        data[modelName] = rows.map((row) => normalizeJsonValue(row) as ExportRow);
        sources.push({ model: modelName, rowCount: rows.length, fields: plan.includedFields });
        if (plan.excludedFields.length > 0) exclusions.push({ model: modelName, reason: 'FIELD_ALLOWLIST', fields: plan.excludedFields.map(({ name }) => name) });
      }

      const processedAt = new Date();
      const manifest = {
        format: 'flowforge-privacy-export-v1',
        protocol: request.protocol,
        scope: request.scope,
        tenantId: request.tenantId,
        subjectUserId: request.subjectUserId,
        period: { from: null, to: processedAt.toISOString(), semantics: 'All currently stored eligible records at processing time' },
        generatedAt: processedAt.toISOString(),
        sources,
        exclusions,
        totalRows,
      };
      const compressed = gzipSync(Buffer.from(JSON.stringify({ manifest, data }), 'utf8'));
      if (compressed.byteLength > MAX_ARTIFACT_BYTES) throw new PayloadTooLargeException('EXPORT_ARTIFACT_LIMIT_EXCEEDED');
      const artifactSha256 = createHash('sha256').update(compressed).digest('hex');
      const artifactExpiresAt = new Date(processedAt.getTime() + ARTIFACT_TTL_MS);
      await this.prisma.$transaction(async (transaction) => {
        await transaction.privacyExportRequest.update({
          where: { id: request.id },
          data: {
            status: hasUnresolvedScopeExclusions ? 'PARTIAL' : 'COMPLETED', processedAt, processingLeaseUntil: null,
            artifactCiphertext: this.encryption.encrypt(compressed.toString('base64')),
            artifactSha256, artifactSizeBytes: compressed.byteLength,
            artifactMimeType: 'application/gzip', artifactExpiresAt,
            artifactManifest: manifest as unknown as Prisma.InputJsonValue,
          },
        });
        await transaction.auditLog.create({
          data: {
            tenantId: request.tenantId, userId: request.requesterUserId, action: 'privacy.export.completed',
            entityType: 'PrivacyExportRequest', entityId: request.id, severity: AuditLogSeverity.INFO,
            metadata: { protocol: request.protocol, scope: request.scope, totalRows, sourceCount: sources.length, artifactSha256, artifactExpiresAt: artifactExpiresAt.toISOString() } as Prisma.InputJsonValue,
            gdprRelevant: true,
          },
        });
      });
    } catch (error) {
      const code = error instanceof PayloadTooLargeException ? error.message : 'EXPORT_PROCESSING_FAILED';
      await this.prisma.privacyExportRequest.updateMany({
        where: { id: request.id, status: 'PROCESSING' },
        data: { status: 'FAILED', processingLeaseUntil: null, lastErrorCode: code },
      });
      await this.prisma.auditLog.create({
        data: {
          tenantId: request.tenantId, userId: request.requesterUserId, action: 'privacy.export.failed',
          entityType: 'PrivacyExportRequest', entityId: request.id, severity: AuditLogSeverity.WARNING,
          metadata: { protocol: request.protocol, code } as Prisma.InputJsonValue, gdprRelevant: true,
        },
      });
      this.logger.warn(`Privacy export ${request.protocol} failed: ${code}`);
    }
  }

  async download(requester: PrivacyExportRequester, protocol: string): Promise<{ buffer: Buffer; fileName: string; sha256: string }> {
    if (!requester.id || !requester.tenantId) throw new UnauthorizedException('A sessão não contém uma identidade e um tenant válidos.');
    const request = await this.prisma.privacyExportRequest.findFirst({
      where: { protocol, tenantId: requester.tenantId, requesterUserId: requester.id },
    });
    if (!request?.artifactCiphertext || !request.artifactExpiresAt || request.artifactExpiresAt <= new Date() || !request.artifactSha256) {
      throw new NotFoundException('Exportação indisponível ou expirada.');
    }
    const compressed = Buffer.from(this.encryption.decrypt(request.artifactCiphertext), 'base64');
    if (createHash('sha256').update(compressed).digest('hex') !== request.artifactSha256) {
      throw new NotFoundException('Exportação indisponível ou expirada.');
    }
    gunzipSync(compressed);
    await this.prisma.auditLog.create({
      data: {
        tenantId: request.tenantId, userId: requester.id, action: 'privacy.export.downloaded',
        entityType: 'PrivacyExportRequest', entityId: request.id, severity: AuditLogSeverity.INFO,
        metadata: { protocol: request.protocol, artifactSha256: request.artifactSha256 } as Prisma.InputJsonValue,
        gdprRelevant: true,
      },
    });
    return { buffer: compressed, fileName: `${request.protocol}.json.gz`, sha256: request.artifactSha256 };
  }

  private async purgeExpiredArtifacts(): Promise<void> {
    const expired = await this.prisma.privacyExportRequest.findMany({
      where: { artifactExpiresAt: { lte: new Date() }, artifactCiphertext: { not: null } },
      select: { id: true, protocol: true, tenantId: true, requesterUserId: true, artifactExpiresAt: true },
      take: 100,
    });
    for (const request of expired) {
      const removed = await this.prisma.privacyExportRequest.updateMany({
        where: { id: request.id, artifactExpiresAt: { lte: new Date() }, artifactCiphertext: { not: null } },
        data: { artifactCiphertext: null, artifactSha256: null, artifactSizeBytes: null, artifactMimeType: null, artifactManifest: Prisma.DbNull },
      });
      if (removed.count === 1) {
        await this.prisma.auditLog.create({
          data: {
            tenantId: request.tenantId, userId: request.requesterUserId, action: 'privacy.export.expired',
            entityType: 'PrivacyExportRequest', entityId: request.id, severity: AuditLogSeverity.INFO,
            metadata: { protocol: request.protocol, expiredAt: request.artifactExpiresAt?.toISOString() ?? null } as Prisma.InputJsonValue,
            gdprRelevant: true,
          },
        });
      }
    }
  }
}
