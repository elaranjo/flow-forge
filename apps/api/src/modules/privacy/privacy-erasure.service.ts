import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AuditLogSeverity, PrivacyErasureStatus, PrivacyRequestScope, Prisma } from '@prisma/client';
import { createHash, randomBytes } from 'node:crypto';
import { PrismaService } from '../../prisma/prisma.service';
import { buildPrivacyExportModelPlan, getPrivacyDeletionDependentPlans, getPrivacyExportModelNames } from './privacy-export-scope';

const MAX_SOURCE_COUNT = 500;
const ANONYMIZABLE_SOURCES = new Set([
  'Company', 'Contact', 'Lead', 'Conversation', 'Message', 'EmailThread', 'EmailMessage',
  'CustomerSupportCase', 'CustomerSupportMessage', 'Note',
]);
const EXTERNAL_OBJECT_SOURCES = new Set(['Attachment', 'ChatAttachment']);

function erasurePseudonym(tenantId: string, model: string, id: string): string {
  const digest = createHash('sha256').update(`flowforge-erasure:${tenantId}:${model}:${id}`).digest('hex').slice(0, 24);
  return `removed+${digest}@privacy.invalid`;
}

export function anonymizationData(model: string, tenantId: string, id: string): Record<string, unknown> | null {
  const pseudonym = erasurePseudonym(tenantId, model, id);
  switch (model) {
    case 'Company': return { name: 'Empresa removida', website: null, industry: null, size: null };
    case 'Contact': return { name: 'Contato removido', email: null, phone: null, position: null };
    case 'Lead': return { name: 'Lead removido', email: null, company: null };
    case 'Conversation': return { subject: null, createdBy: null, customerNumber: null, metadata: Prisma.DbNull };
    case 'Message': return { content: null, senderId: null, metadata: Prisma.DbNull };
    case 'EmailThread': return { externalThreadId: pseudonym, subject: null, participants: Prisma.DbNull };
    case 'EmailMessage': return {
      providerMessageId: pseudonym, fromEmail: pseudonym, toEmails: [], ccEmails: Prisma.DbNull,
      subject: null, textBody: null, htmlBody: null, providerMetadata: Prisma.DbNull,
    };
    case 'CustomerSupportCase': return { requesterName: 'Solicitante removido', requesterEmail: pseudonym, subject: 'Solicitação redigida' };
    case 'CustomerSupportMessage': return { authorName: 'Usuário removido', body: '[conteúdo removido]' };
    case 'Note': return { content: '[conteúdo removido]' };
    default: return null;
  }
}

const ERASURE_REQUEST_PUBLIC_SELECT = {
  id: true,
  protocol: true,
  requesterUserId: true,
  scope: true,
  status: true,
  requestedAt: true,
  impactPreview: true,
  retentionPolicyVersion: true,
  approvedAt: true,
  completedAt: true,
  sources: {
    orderBy: { sourceKey: 'asc' },
    select: {
      sourceKey: true,
      status: true,
      affectedCount: true,
      action: true,
      reasonCode: true,
      exceptionOwner: true,
      exceptionDueAt: true,
      evidenceReference: true,
      startedAt: true,
      completedAt: true,
    },
  },
} satisfies Prisma.PrivacyErasureRequestSelect;

export interface PrivacyErasureRequester {
  id: string;
  tenantId: string;
  role: string;
}

interface RetentionHoldInput {
  reasonCode: string;
  owner: string;
  dueAt: string;
  evidenceReference: string;
}

interface ReleaseRetentionHoldInput {
  reasonCode: string;
  evidenceReference: string;
}

interface SourceClassificationInput {
  action: 'DELETE' | 'ANONYMIZE' | 'PROVIDER_REQUEST' | 'NOT_APPLICABLE';
  reasonCode: string;
  evidenceReference: string;
}

@Injectable()
export class PrivacyErasureService {
  constructor(private readonly prisma: PrismaService, private readonly config: ConfigService) {}

  private activeRetentionPolicy(): { version: string; approvalReference: string } | null {
    const version = this.config.get<string>('PRIVACY_RETENTION_POLICY_VERSION')?.trim();
    const approvalReference = this.config.get<string>('PRIVACY_RETENTION_POLICY_APPROVAL_REFERENCE')?.trim();
    if (!version || !approvalReference) return null;
    return { version, approvalReference };
  }

  async createRequest(requester: PrivacyErasureRequester, scope: PrivacyRequestScope, idempotencyKey: string) {
    const account = await this.verifiedAccount(requester);
    if (scope === PrivacyRequestScope.TENANT && account.role !== 'ADMIN') {
      throw new ForbiddenException('Somente um administrador pode solicitar eliminação do tenant.');
    }
    const existing = await this.prisma.privacyErasureRequest.findFirst({
      where: { tenantId: account.tenantId, requesterUserId: account.id, idempotencyKey },
      select: ERASURE_REQUEST_PUBLIC_SELECT,
    });
    if (existing) return existing;

    const subjectUserId = scope === PrivacyRequestScope.SELF ? account.id : null;
    const impact = await this.previewImpact({ scope, tenantId: account.tenantId, subjectUserId });
    const protocol = `FF-ERASE-${randomBytes(6).toString('hex').toUpperCase()}`;
    try {
      return await this.prisma.$transaction(async (transaction) => {
        const created = await transaction.privacyErasureRequest.create({
          data: {
            protocol, idempotencyKey, tenantId: account.tenantId, requesterUserId: account.id, subjectUserId,
            scope, status: PrivacyErasureStatus.AWAITING_APPROVAL, identityMethod: 'AUTHENTICATED_VERIFIED_EMAIL',
            identityVerifiedAt: new Date(), impactPreview: impact.preview as Prisma.InputJsonValue,
            sources: { create: impact.sources },
          },
          select: ERASURE_REQUEST_PUBLIC_SELECT,
        });
        await transaction.auditLog.create({
          data: {
            tenantId: account.tenantId, userId: account.id, action: 'privacy.erasure.requested',
            entityType: 'PrivacyErasureRequest', entityId: created.id, severity: AuditLogSeverity.INFO,
            metadata: { protocol, scope, identityMethod: 'AUTHENTICATED_VERIFIED_EMAIL', sourceCount: impact.sources.length } as Prisma.InputJsonValue,
            gdprRelevant: true,
          },
        });
        return created;
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        const replay = await this.prisma.privacyErasureRequest.findFirst({
          where: { tenantId: account.tenantId, requesterUserId: account.id, idempotencyKey },
          select: ERASURE_REQUEST_PUBLIC_SELECT,
        });
        if (replay) return replay;
      }
      throw error;
    }
  }

  async listOwnRequests(requester: PrivacyErasureRequester) {
    const account = await this.verifiedAccount(requester);
    const where: Prisma.PrivacyErasureRequestWhereInput = account.role === 'ADMIN'
      ? { tenantId: account.tenantId, OR: [{ requesterUserId: account.id }, { status: PrivacyErasureStatus.AWAITING_APPROVAL }] }
      : { tenantId: account.tenantId, requesterUserId: account.id };
    return this.prisma.privacyErasureRequest.findMany({
      where,
      orderBy: { requestedAt: 'desc' },
      select: ERASURE_REQUEST_PUBLIC_SELECT,
    });
  }

  async approve(requester: PrivacyErasureRequester, protocol: string) {
    const account = await this.verifiedAccount(requester);
    if (account.role !== 'ADMIN') throw new ForbiddenException('Somente um administrador do tenant pode aprovar a eliminação.');
    const policy = this.activeRetentionPolicy();
    if (!policy) throw new ConflictException('A política de retenção aprovada não está configurada; a aprovação permanece bloqueada.');
    await this.prisma.$transaction(async (transaction) => {
      const current = await transaction.privacyErasureRequest.findFirst({
        where: { protocol, tenantId: account.tenantId },
        select: { id: true, requesterUserId: true, subjectUserId: true, scope: true, status: true, retentionPolicyVersion: true, retentionPolicyApprovalReference: true },
      });
      if (!current) throw new NotFoundException('Protocolo de eliminação não encontrado.');
      if (current.requesterUserId === account.id) throw new ForbiddenException('A aprovação deve ser feita por outro administrador verificado do tenant.');
      if (current.status !== PrivacyErasureStatus.AWAITING_APPROVAL) throw new ConflictException('O protocolo já saiu da etapa de revisão.');
      if (current.retentionPolicyVersion !== policy.version || current.retentionPolicyApprovalReference !== policy.approvalReference) {
        throw new ConflictException('As fontes ainda não foram revisadas com a versão e aprovação ativas da política de retenção.');
      }
      const unresolved = await transaction.privacyErasureSource.count({ where: {
        requestId: current.id,
        OR: [{ status: 'REVIEW_REQUIRED' }, { status: 'RETENTION_HOLD', exceptionDueAt: { lte: new Date() } }],
      } });
      if (unresolved > 0) throw new ConflictException(`Ainda há ${unresolved} fontes sem classificação ou exceção de retenção.`);
      const changed = await transaction.privacyErasureRequest.updateMany({
        where: {
          id: current.id, status: PrivacyErasureStatus.AWAITING_APPROVAL,
          retentionPolicyVersion: policy.version, retentionPolicyApprovalReference: policy.approvalReference,
        },
        data: { status: PrivacyErasureStatus.APPROVED, approvedByUserId: account.id, approvedAt: new Date() },
      });
      if (changed.count !== 1) throw new ConflictException('O protocolo foi revisado em outra solicitação.');
      if (current.scope === PrivacyRequestScope.TENANT) {
        await this.suspendTenantProcessing(transaction, account.tenantId, account.id, protocol);
      }
      await transaction.auditLog.create({
        data: {
          tenantId: account.tenantId, userId: account.id, action: 'privacy.erasure.approved',
          entityType: 'PrivacyErasureRequest', entityId: current.id, severity: AuditLogSeverity.INFO,
          metadata: { protocol, status: PrivacyErasureStatus.APPROVED, policyVersion: policy.version, policyApprovalReference: policy.approvalReference } as Prisma.InputJsonValue,
          gdprRelevant: true,
        },
      });
      return transaction.privacyErasureRequest.findUnique({ where: { id: current.id }, select: ERASURE_REQUEST_PUBLIC_SELECT });
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    return this.processApproved(requester, protocol);
  }

  async processApproved(requester: PrivacyErasureRequester, protocol: string) {
    const account = await this.verifiedAccount(requester);
    if (account.role !== 'ADMIN') throw new ForbiddenException('Somente um administrador do tenant pode processar uma eliminação aprovada.');
    const policy = this.activeRetentionPolicy();
    if (!policy) throw new ConflictException('A política de retenção aprovada não está configurada; o processamento permanece bloqueado.');
    const request = await this.prisma.privacyErasureRequest.findFirst({
      where: { protocol, tenantId: account.tenantId, status: { in: [PrivacyErasureStatus.APPROVED, PrivacyErasureStatus.PROCESSING, PrivacyErasureStatus.PARTIAL] } },
      select: {
        id: true, tenantId: true, requesterUserId: true, subjectUserId: true, scope: true,
        status: true, retentionPolicyVersion: true, retentionPolicyApprovalReference: true,
        sources: { select: { id: true, sourceKey: true, status: true, action: true } },
      },
    });
    if (!request) throw new NotFoundException('Protocolo aprovado não encontrado.');
    if (request.retentionPolicyVersion !== policy.version || request.retentionPolicyApprovalReference !== policy.approvalReference) {
      throw new ConflictException('A política ativa mudou; reavalie o protocolo antes de processar fontes.');
    }

    await this.prisma.privacyErasureRequest.updateMany({
      where: { id: request.id, tenantId: account.tenantId, status: { in: [PrivacyErasureStatus.APPROVED, PrivacyErasureStatus.PROCESSING, PrivacyErasureStatus.PARTIAL] } },
      data: { status: PrivacyErasureStatus.PROCESSING, processingStartedAt: new Date() },
    });

    let candidates = request.sources.filter((source) => source.status === 'PENDING' || source.status === 'FAILED');
    for (let pass = 0; pass <= candidates.length; pass += 1) {
      let completedInPass = false;
      const retryNextPass: typeof candidates = [];
      for (const source of candidates) {
        if (source.sourceKey === 'PrivacyErasureRequest' || source.sourceKey === 'PrivacyErasureSource') {
          await this.failSource(request.id, account.tenantId, source.id, 'PRIVACY_PROTOCOL_RETENTION_REQUIRED');
          continue;
        }
        if (source.action === 'DELETE' && EXTERNAL_OBJECT_SOURCES.has(source.sourceKey)) {
          await this.failSource(request.id, account.tenantId, source.id, 'EXTERNAL_OBJECT_DELETION_UNVERIFIED');
          continue;
        }
        if (source.action !== 'DELETE' && source.action !== 'ANONYMIZE') {
          await this.failSource(request.id, account.tenantId, source.id, 'SOURCE_ACTION_HANDLER_REQUIRED');
          continue;
        }
        if (source.action === 'ANONYMIZE' && !ANONYMIZABLE_SOURCES.has(source.sourceKey)) {
          await this.failSource(request.id, account.tenantId, source.id, 'ANONYMIZATION_HANDLER_REQUIRED');
          continue;
        }
        const plan = buildPrivacyExportModelPlan(source.sourceKey, {
          scope: request.scope, tenantId: request.tenantId, subjectUserId: request.subjectUserId,
        });
        if (!plan.included || !plan.where) {
          await this.failSource(request.id, account.tenantId, source.id, `UNSAFE_SCOPE_${plan.excludedReason ?? 'UNKNOWN'}`);
          continue;
        }
        const scopeWhere = plan.where;
        const delegateName = `${source.sourceKey[0].toLowerCase()}${source.sourceKey.slice(1)}`;
        let result: { state: 'ALREADY_PROCESSED' | 'DEPENDENT_RECORDS_REMAIN' | 'COMPLETED'; deleted: number };
        try {
          result = await this.prisma.$transaction(async (transaction) => {
          const sourceClaim = await transaction.privacyErasureSource.updateMany({
            where: { id: source.id, requestId: request.id, status: { in: ['PENDING', 'FAILED'] } },
            data: { status: 'PROCESSING', startedAt: new Date(), reasonCode: null },
          });
          if (sourceClaim.count !== 1) return { state: 'ALREADY_PROCESSED' as const, deleted: 0 };
          const delegates = transaction as unknown as Record<string, {
            count?: (args: { where: Record<string, unknown> }) => Promise<number>;
            deleteMany?: (args: { where: Record<string, unknown> }) => Promise<{ count: number }>;
            findMany?: (args: { where: Record<string, unknown>; select: { id: true } }) => Promise<Array<{ id: string }>>;
            updateMany?: (args: { where: Record<string, unknown>; data: Record<string, unknown> }) => Promise<{ count: number }>;
          }>;
          const targetDelegate = delegates[delegateName];
          if (source.action === 'DELETE') {
            if (!targetDelegate?.deleteMany) throw new ConflictException(`Fonte sem executor de exclusão: ${source.sourceKey}.`);
            for (const dependent of getPrivacyDeletionDependentPlans(source.sourceKey, scopeWhere)) {
              const dependentDelegate = delegates[`${dependent.model[0].toLowerCase()}${dependent.model.slice(1)}`];
              if (!dependentDelegate?.count) throw new ConflictException(`Não foi possível verificar dependências da fonte ${source.sourceKey}.`);
              const count = await dependentDelegate.count({ where: dependent.where });
              if (count > 0) {
                await transaction.privacyErasureSource.updateMany({
                  where: { id: source.id, requestId: request.id, status: 'PROCESSING' },
                  data: { status: 'FAILED', reasonCode: 'DEPENDENT_RECORDS_REMAIN', completedAt: null },
                });
                return { state: 'DEPENDENT_RECORDS_REMAIN' as const, deleted: 0 };
              }
            }
          }
          let processedCount = 0;
          if (source.action === 'DELETE') {
            processedCount = (await targetDelegate.deleteMany!({ where: scopeWhere })).count;
          } else {
            if (!targetDelegate?.findMany || !targetDelegate.updateMany) throw new ConflictException(`Fonte sem executor de anonimização: ${source.sourceKey}.`);
            const rows = await targetDelegate.findMany({ where: scopeWhere, select: { id: true } });
            for (const row of rows) {
              const data = anonymizationData(source.sourceKey, account.tenantId, row.id);
              if (!data) throw new ConflictException(`Fonte sem mapeamento de anonimização: ${source.sourceKey}.`);
              processedCount += (await targetDelegate.updateMany({ where: { AND: [scopeWhere, { id: row.id }] }, data })).count;
            }
          }
          await transaction.privacyErasureSource.updateMany({
            where: { id: source.id, requestId: request.id, status: 'PROCESSING' },
            data: { status: 'COMPLETED', affectedCount: processedCount, completedAt: new Date(), reasonCode: null },
          });
          await transaction.auditLog.create({
            data: {
              tenantId: account.tenantId, userId: account.id,
              action: source.action === 'DELETE' ? 'privacy.erasure.source_deleted' : 'privacy.erasure.source_anonymized',
              entityType: 'PrivacyErasureRequest', entityId: request.id, severity: AuditLogSeverity.WARNING,
              metadata: { protocol, sourceKey: source.sourceKey, action: source.action, processedCount, policyVersion: policy.version } as Prisma.InputJsonValue,
              gdprRelevant: true,
            },
          });
          return { state: 'COMPLETED' as const, deleted: processedCount };
          }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
        } catch {
          await this.failSource(request.id, account.tenantId, source.id, 'SOURCE_PROCESSING_FAILED');
          continue;
        }
        if (result.state === 'COMPLETED') completedInPass = true;
        else if (result.state === 'DEPENDENT_RECORDS_REMAIN') retryNextPass.push(source);
      }
      candidates = retryNextPass;
      if (!completedInPass || candidates.length === 0) break;
    }

    return this.prisma.$transaction(async (transaction) => {
      const sources = await transaction.privacyErasureSource.findMany({
        where: { requestId: request.id }, select: { status: true },
      });
      const complete = sources.every((source) => source.status === 'COMPLETED' || source.status === 'NOT_APPLICABLE');
      const status = complete ? PrivacyErasureStatus.COMPLETED : PrivacyErasureStatus.PARTIAL;
      await transaction.privacyErasureRequest.updateMany({
        where: { id: request.id, tenantId: account.tenantId, status: PrivacyErasureStatus.PROCESSING },
        data: { status, completedAt: complete ? new Date() : null },
      });
      await transaction.auditLog.create({
        data: {
          tenantId: account.tenantId, userId: account.id, action: 'privacy.erasure.processing_finished',
          entityType: 'PrivacyErasureRequest', entityId: request.id,
          severity: complete ? AuditLogSeverity.INFO : AuditLogSeverity.WARNING,
          metadata: { protocol, status, completedSources: sources.filter((source) => source.status === 'COMPLETED' || source.status === 'NOT_APPLICABLE').length, totalSources: sources.length } as Prisma.InputJsonValue,
          gdprRelevant: true,
        },
      });
      return transaction.privacyErasureRequest.findUnique({ where: { id: request.id }, select: ERASURE_REQUEST_PUBLIC_SELECT });
    });
  }

  private async failSource(requestId: string, tenantId: string, sourceId: string, reasonCode: string): Promise<void> {
    await this.prisma.privacyErasureSource.updateMany({
      where: { id: sourceId, requestId, request: { tenantId }, status: { in: ['PENDING', 'FAILED'] } },
      data: { status: 'FAILED', reasonCode, completedAt: null },
    });
  }

  async reject(requester: PrivacyErasureRequester, protocol: string, reason: string) {
    const account = await this.verifiedAccount(requester);
    if (account.role !== 'ADMIN') throw new ForbiddenException('Somente um administrador do tenant pode revisar a solicitação.');
    const normalizedReason = reason.trim().slice(0, 500);
    if (!normalizedReason) throw new BadRequestException('Informe o fundamento da rejeição.');
    return this.changeStatus(account, protocol, PrivacyErasureStatus.REJECTED, {
      approvedByUserId: account.id, rejectedAt: new Date(), rejectionReason: normalizedReason,
    }, 'privacy.erasure.rejected', { reason: normalizedReason });
  }

  async addRetentionHold(requester: PrivacyErasureRequester, protocol: string, sourceKey: string, input: RetentionHoldInput) {
    const account = await this.verifiedAccount(requester);
    if (account.role !== 'ADMIN') throw new ForbiddenException('Somente um administrador do tenant pode registrar uma exceção de retenção.');
    const dueAt = new Date(input.dueAt);
    if (!Number.isFinite(dueAt.getTime()) || dueAt <= new Date()) throw new BadRequestException('O prazo da exceção deve ser futuro.');
    const policy = this.activeRetentionPolicy();
    if (!policy) throw new ConflictException('A política de retenção aprovada não está configurada; não é possível registrar uma exceção.');
    return this.prisma.$transaction(async (transaction) => {
      await transaction.$queryRaw(Prisma.sql`
        SELECT pg_advisory_xact_lock(hashtext(${account.tenantId}), hashtext(${`flowforge-retention:${sourceKey}`}))
      `);
      const request = await transaction.privacyErasureRequest.findFirst({
        where: { protocol, tenantId: account.tenantId, status: PrivacyErasureStatus.AWAITING_APPROVAL },
        select: { id: true, retentionPolicyVersion: true, retentionPolicyApprovalReference: true },
      });
      if (!request) throw new NotFoundException('Protocolo pendente de revisão não encontrado.');
      if (request.retentionPolicyVersion && (request.retentionPolicyVersion !== policy.version || request.retentionPolicyApprovalReference !== policy.approvalReference)) {
        throw new ConflictException('A política ativa mudou; reinicie a revisão antes de registrar a exceção.');
      }
      const versioned = await transaction.privacyErasureRequest.updateMany({
        where: {
          id: request.id, status: PrivacyErasureStatus.AWAITING_APPROVAL,
          OR: [
            { retentionPolicyVersion: null, retentionPolicyApprovalReference: null },
            { retentionPolicyVersion: policy.version, retentionPolicyApprovalReference: policy.approvalReference },
          ],
        },
        data: { retentionPolicyVersion: policy.version, retentionPolicyApprovalReference: policy.approvalReference },
      });
      if (versioned.count !== 1) throw new ConflictException('A política ativa mudou ou a solicitação foi aprovada; revise novamente.');
      const source = await transaction.privacyErasureSource.updateMany({
        where: { requestId: request.id, sourceKey },
        data: {
          status: 'RETENTION_HOLD', action: 'RETAIN', reasonCode: input.reasonCode.trim(),
          exceptionOwner: input.owner.trim(), exceptionDueAt: dueAt,
          evidenceReference: input.evidenceReference.trim(),
        },
      });
      if (source.count !== 1) throw new NotFoundException('Fonte não encontrada neste protocolo.');
      await transaction.auditLog.create({
        data: {
          tenantId: account.tenantId, userId: account.id, action: 'privacy.erasure.retention_hold_recorded',
          entityType: 'PrivacyErasureRequest', entityId: request.id, severity: AuditLogSeverity.WARNING,
          metadata: { protocol, sourceKey, reasonCode: input.reasonCode.trim(), owner: input.owner.trim(), dueAt: dueAt.toISOString(), evidenceReference: input.evidenceReference.trim() } as Prisma.InputJsonValue,
          gdprRelevant: true,
        },
      });
      return transaction.privacyErasureSource.findFirst({ where: { requestId: request.id, sourceKey } });
    });
  }

  async releaseRetentionHold(requester: PrivacyErasureRequester, protocol: string, sourceKey: string, input: ReleaseRetentionHoldInput) {
    const account = await this.verifiedAccount(requester);
    if (account.role !== 'ADMIN') throw new ForbiddenException('Somente um administrador do tenant pode liberar uma exceção de retenção.');
    const policy = this.activeRetentionPolicy();
    if (!policy) throw new ConflictException('A política de retenção aprovada não está configurada; a exceção permanece ativa.');
    const reasonCode = input.reasonCode.trim().slice(0, 80);
    const evidenceReference = input.evidenceReference.trim().slice(0, 255);
    if (!reasonCode || !evidenceReference) throw new BadRequestException('Informe o motivo e a evidência da liberação.');

    return this.prisma.$transaction(async (transaction) => {
      await transaction.$queryRaw(Prisma.sql`
        SELECT pg_advisory_xact_lock(hashtext(${account.tenantId}), hashtext(${`flowforge-retention:${sourceKey}`}))
      `);
      const request = await transaction.privacyErasureRequest.findFirst({
        where: { protocol, tenantId: account.tenantId, status: PrivacyErasureStatus.AWAITING_APPROVAL },
        select: { id: true, retentionPolicyVersion: true, retentionPolicyApprovalReference: true },
      });
      if (!request) throw new NotFoundException('Protocolo pendente de revisão não encontrado.');
      if (request.retentionPolicyVersion && (request.retentionPolicyVersion !== policy.version || request.retentionPolicyApprovalReference !== policy.approvalReference)) {
        throw new ConflictException('A política ativa mudou; reinicie a revisão antes de liberar a exceção.');
      }

      const versioned = await transaction.privacyErasureRequest.updateMany({
        where: {
          id: request.id,
          status: PrivacyErasureStatus.AWAITING_APPROVAL,
          OR: [
            { retentionPolicyVersion: null, retentionPolicyApprovalReference: null },
            { retentionPolicyVersion: policy.version, retentionPolicyApprovalReference: policy.approvalReference },
          ],
        },
        data: { retentionPolicyVersion: policy.version, retentionPolicyApprovalReference: policy.approvalReference },
      });
      if (versioned.count !== 1) throw new ConflictException('A política ativa mudou ou a solicitação foi aprovada; revise novamente.');

      const released = await transaction.privacyErasureSource.updateMany({
        where: { requestId: request.id, sourceKey, status: 'RETENTION_HOLD' },
        data: {
          status: 'REVIEW_REQUIRED',
          reasonCode: null,
          exceptionOwner: null,
          exceptionDueAt: null,
          evidenceReference: null,
        },
      });
      if (released.count !== 1) throw new NotFoundException('Exceção ativa não encontrada neste protocolo.');

      await transaction.auditLog.create({
        data: {
          tenantId: account.tenantId,
          userId: account.id,
          action: 'privacy.erasure.retention_hold_released',
          entityType: 'PrivacyErasureRequest',
          entityId: request.id,
          severity: AuditLogSeverity.WARNING,
          metadata: { protocol, sourceKey, reasonCode, evidenceReference, policyVersion: policy.version, policyApprovalReference: policy.approvalReference } as Prisma.InputJsonValue,
          gdprRelevant: true,
        },
      });
      return transaction.privacyErasureSource.findFirst({ where: { requestId: request.id, sourceKey } });
    });
  }

  async classifySource(requester: PrivacyErasureRequester, protocol: string, sourceKey: string, input: SourceClassificationInput) {
    const account = await this.verifiedAccount(requester);
    if (account.role !== 'ADMIN') throw new ForbiddenException('Somente um administrador do tenant pode classificar fontes de eliminação.');
    const policy = this.activeRetentionPolicy();
    if (!policy) throw new ConflictException('A política de retenção aprovada não está configurada; a classificação permanece bloqueada.');
    return this.prisma.$transaction(async (transaction) => {
      const request = await transaction.privacyErasureRequest.findFirst({
        where: { protocol, tenantId: account.tenantId, status: PrivacyErasureStatus.AWAITING_APPROVAL },
        select: { id: true, retentionPolicyVersion: true, retentionPolicyApprovalReference: true },
      });
      if (!request) throw new NotFoundException('Protocolo pendente de revisão não encontrado.');
      if (request.retentionPolicyVersion && (request.retentionPolicyVersion !== policy.version || request.retentionPolicyApprovalReference !== policy.approvalReference)) {
        throw new ConflictException('A política ativa mudou; reinicie a revisão antes de classificar as fontes.');
      }
      const status = input.action === 'NOT_APPLICABLE' ? 'NOT_APPLICABLE' : 'PENDING';
      const versioned = await transaction.privacyErasureRequest.updateMany({
        where: {
          id: request.id, status: PrivacyErasureStatus.AWAITING_APPROVAL,
          OR: [
            { retentionPolicyVersion: null, retentionPolicyApprovalReference: null },
            { retentionPolicyVersion: policy.version, retentionPolicyApprovalReference: policy.approvalReference },
          ],
        },
        data: { retentionPolicyVersion: policy.version, retentionPolicyApprovalReference: policy.approvalReference },
      });
      if (versioned.count !== 1) throw new ConflictException('A política ativa mudou ou a solicitação foi aprovada; revise novamente.');
      const changed = await transaction.privacyErasureSource.updateMany({
        where: { requestId: request.id, sourceKey, status: { in: ['REVIEW_REQUIRED', 'PENDING', 'NOT_APPLICABLE'] } },
        data: { status, action: input.action, reasonCode: input.reasonCode.trim(), evidenceReference: input.evidenceReference.trim() },
      });
      if (changed.count !== 1) throw new NotFoundException('Fonte não encontrada ou já processada neste protocolo.');
      await transaction.auditLog.create({
        data: {
          tenantId: account.tenantId, userId: account.id, action: 'privacy.erasure.source_classified',
          entityType: 'PrivacyErasureRequest', entityId: request.id, severity: AuditLogSeverity.INFO,
          metadata: { protocol, sourceKey, action: input.action, reasonCode: input.reasonCode.trim(), evidenceReference: input.evidenceReference.trim(), policyVersion: policy.version, policyApprovalReference: policy.approvalReference } as Prisma.InputJsonValue,
          gdprRelevant: true,
        },
      });
      return transaction.privacyErasureSource.findFirst({ where: { requestId: request.id, sourceKey } });
    });
  }

  private async verifiedAccount(requester: PrivacyErasureRequester) {
    if (!requester.id || !requester.tenantId) throw new UnauthorizedException('A sessão não contém uma identidade e um tenant válidos.');
    const account = await this.prisma.user.findFirst({
      where: { id: requester.id, tenantId: requester.tenantId },
      select: { id: true, tenantId: true, role: true, emailVerified: true },
    });
    if (!account?.emailVerified) throw new ForbiddenException('Confirme o e-mail da conta antes de solicitar ou revisar uma eliminação.');
    return account;
  }

  private async suspendTenantProcessing(transaction: Prisma.TransactionClient, tenantId: string, actorUserId: string, protocol: string): Promise<void> {
    const activations = await transaction.tenantProviderActivation.findMany({
      where: { tenantId },
      select: { id: true, provider: true, syncEnabled: true, sendEnabled: true, sequencesEnabled: true },
    });
    for (const activation of activations) {
      if (!activation.syncEnabled && !activation.sendEnabled && !activation.sequencesEnabled) continue;
      await transaction.tenantProviderActivation.updateMany({
        where: { id: activation.id, tenantId },
        data: { syncEnabled: false, sendEnabled: false, sequencesEnabled: false },
      });
      await transaction.providerActivationAudit.create({
        data: {
          tenantId, activationId: activation.id, actorUserId, provider: activation.provider,
          beforeState: { syncEnabled: activation.syncEnabled, sendEnabled: activation.sendEnabled, sequencesEnabled: activation.sequencesEnabled } as Prisma.InputJsonValue,
          afterState: { syncEnabled: false, sendEnabled: false, sequencesEnabled: false, reason: 'PRIVACY_ERASURE', protocol } as Prisma.InputJsonValue,
        },
      });
    }

    const activeSequences = await transaction.salesSequence.findMany({ where: { tenantId, status: 'ACTIVE' }, select: { id: true } });
    const sequenceIds = activeSequences.map(({ id }) => id);
    if (sequenceIds.length > 0) {
      await transaction.salesSequence.updateMany({ where: { id: { in: sequenceIds }, tenantId, status: 'ACTIVE' }, data: { status: 'PAUSED' } });
      const runs = await transaction.salesSequenceExecution.findMany({
        where: { tenantId, sequenceId: { in: sequenceIds }, status: { in: ['QUEUED', 'RUNNING'] } },
        select: { id: true, temporalWorkflowId: true, status: true },
      });
      for (const run of runs) {
        if (run.temporalWorkflowId) {
          await transaction.temporalCommand.upsert({
            where: { idempotencyKey: `privacy-erasure:${protocol}:cancel:sales-sequence:${run.id}` },
            create: {
              tenantId, workflowId: run.temporalWorkflowId, commandType: 'CANCEL',
              idempotencyKey: `privacy-erasure:${protocol}:cancel:sales-sequence:${run.id}`,
            },
            update: {},
          });
        } else {
          await transaction.salesSequenceExecution.updateMany({
            where: { id: run.id, tenantId, status: 'QUEUED', temporalWorkflowId: null },
            data: { status: 'CANCELLED', stopReason: 'PRIVACY_ERASURE', completedAt: new Date() },
          });
        }
      }
    }

    const activeWorkflows = await transaction.workflow.findMany({ where: { tenantId, status: 'ACTIVE' }, select: { id: true } });
    const workflowIds = activeWorkflows.map(({ id }) => id);
    if (workflowIds.length === 0) return;
    await transaction.workflow.updateMany({ where: { id: { in: workflowIds }, tenantId, status: 'ACTIVE' }, data: { status: 'INACTIVE' } });
    const executions = await transaction.workflowExecution.findMany({
      where: { workflowId: { in: workflowIds }, status: { in: ['QUEUED', 'PENDING', 'RUNNING'] } },
      select: { id: true, workflowId: true, status: true },
    });
    for (const execution of executions) {
      const temporalWorkflowId = `dsl-${execution.workflowId}-${execution.id}`;
      await transaction.temporalCommand.upsert({
        where: { idempotencyKey: `privacy-erasure:${protocol}:cancel:workflow:${execution.id}` },
        create: {
          tenantId, workflowId: temporalWorkflowId, commandType: 'CANCEL',
          idempotencyKey: `privacy-erasure:${protocol}:cancel:workflow:${execution.id}`,
        },
        update: {},
      });
      await transaction.auditLog.create({
        data: {
          tenantId, userId: actorUserId, action: 'privacy.erasure.workflow_cancellation_queued',
          entityType: 'WorkflowExecution', entityId: execution.id, severity: AuditLogSeverity.WARNING,
          metadata: { protocol, temporalWorkflowId, previousStatus: execution.status } as Prisma.InputJsonValue,
          gdprRelevant: true,
        },
      });
    }
  }

  private async previewImpact(request: { scope: PrivacyRequestScope; tenantId: string; subjectUserId: string | null }) {
    const modelNames = getPrivacyExportModelNames();
    if (modelNames.length > MAX_SOURCE_COUNT) throw new ConflictException('O inventário de fontes excede o limite seguro de revisão.');
    const sources: Array<{ sourceKey: string; status: 'REVIEW_REQUIRED'; affectedCount: number | null; action: string; reasonCode: string | null }> = [];
    for (const sourceKey of modelNames) {
      const plan = buildPrivacyExportModelPlan(sourceKey, request);
      if (!plan.included || !plan.where) {
        sources.push({ sourceKey, status: 'REVIEW_REQUIRED', affectedCount: null, action: 'REVIEW', reasonCode: plan.excludedReason ?? 'SCOPE_UNRESOLVED' });
        continue;
      }
      const delegateName = `${sourceKey[0].toLowerCase()}${sourceKey.slice(1)}`;
      const delegate = (this.prisma as unknown as Record<string, { count?: (args: { where: Record<string, unknown> }) => Promise<number> }>)[delegateName];
      if (!delegate || typeof delegate.count !== 'function') {
        sources.push({ sourceKey, status: 'REVIEW_REQUIRED', affectedCount: null, action: 'REVIEW', reasonCode: 'NO_COUNT_DELEGATE' });
        continue;
      }
      const affectedCount = await delegate.count({ where: plan.where });
      sources.push({ sourceKey, status: 'REVIEW_REQUIRED', affectedCount, action: 'REVIEW', reasonCode: 'RETENTION_POLICY_REQUIRED' });
    }
    return {
      sources,
      preview: {
        generatedAt: new Date().toISOString(),
        scope: request.scope,
        countsKnown: sources.filter((source) => source.affectedCount !== null).length,
        countsUnknown: sources.filter((source) => source.affectedCount === null).map((source) => ({ source: source.sourceKey, reason: source.reasonCode })),
        requiresPolicyReview: true,
        destructiveExecutionStarted: false,
      },
    };
  }

  private async changeStatus(account: { id: string; tenantId: string }, protocol: string, status: PrivacyErasureStatus, fields: Record<string, unknown>, action: string, extraMetadata: Record<string, unknown> = {}, requireIndependentReviewer = false) {
    const request = await this.prisma.privacyErasureRequest.findFirst({
      where: { protocol, tenantId: account.tenantId }, select: { id: true, requesterUserId: true, status: true },
    });
    if (!request) throw new NotFoundException('Protocolo de eliminação não encontrado.');
    if (requireIndependentReviewer && request.requesterUserId === account.id) {
      throw new ForbiddenException('A aprovação deve ser feita por outro administrador verificado do tenant.');
    }
    if (request.status !== PrivacyErasureStatus.AWAITING_APPROVAL) {
      if (request.status === status) return this.prisma.privacyErasureRequest.findUnique({ where: { id: request.id }, select: ERASURE_REQUEST_PUBLIC_SELECT });
      throw new ConflictException('O protocolo já saiu da etapa de revisão.');
    }
    return this.prisma.$transaction(async (transaction) => {
      const changed = await transaction.privacyErasureRequest.updateMany({
        where: { id: request.id, status: PrivacyErasureStatus.AWAITING_APPROVAL },
        data: { status, ...fields },
      });
      if (changed.count !== 1) throw new ConflictException('O protocolo foi revisado em outra solicitação.');
      await transaction.auditLog.create({
        data: {
          tenantId: account.tenantId, userId: account.id, action, entityType: 'PrivacyErasureRequest',
          entityId: request.id, severity: AuditLogSeverity.INFO,
          metadata: { protocol, status, ...extraMetadata } as Prisma.InputJsonValue, gdprRelevant: true,
        },
      });
      return transaction.privacyErasureRequest.findUnique({ where: { id: request.id }, select: ERASURE_REQUEST_PUBLIC_SELECT });
    });
  }
}
