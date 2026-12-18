import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { AuditLogSeverity, Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { recordAuditLogRetentionFailure } from '../../metrics/business-metrics';

const RETENTION_LOCK_NAMESPACE = 'flowforge-retention:AuditLog';

export interface AuditLogRetentionPolicyUpdate {
  defaultRetentionDays?: number;
  gdprRetentionDays?: number;
  soc2RetentionDays?: number;
}

@Injectable()
export class AuditLogRetentionService {
  private readonly logger = new Logger(AuditLogRetentionService.name);

  constructor(private prisma: PrismaService) {}

  async getOrCreatePolicy(tenantId: string) {
    let policy = await this.prisma.auditLogRetentionPolicy.findUnique({
      where: { tenantId },
    });

    if (!policy) {
      policy = await this.prisma.auditLogRetentionPolicy.create({
        data: {
          tenantId,
          defaultRetentionDays: 90,
          gdprRetentionDays: 365,
          soc2RetentionDays: 2555, // 7 years
          autoDeleteEnabled: false,
        },
      });
      this.logger.log(`Created unapproved retention draft for tenant ${tenantId}`);
    }

    return policy;
  }

  async updatePolicy(
    tenantId: string,
    actorId: string,
    data: AuditLogRetentionPolicyUpdate,
  ) {
    return this.prisma.$transaction(async (tx) => {
      const policy = await tx.auditLogRetentionPolicy.upsert({
        where: { tenantId },
        create: {
          tenantId,
          defaultRetentionDays: data.defaultRetentionDays ?? 90,
          gdprRetentionDays: data.gdprRetentionDays ?? 365,
          soc2RetentionDays: data.soc2RetentionDays ?? 2555,
          autoDeleteEnabled: false,
        },
        update: {
          ...data,
          autoDeleteEnabled: false,
          policyVersion: null,
          approvalReference: null,
          approvedBy: null,
          approvedAt: null,
        },
      });

      await tx.auditLog.create({
        data: {
          tenantId,
          userId: actorId,
          action: 'RETENTION_POLICY_DRAFT_UPDATED',
          entityType: 'AUDIT_LOG_RETENTION_POLICY',
          entityId: policy.id,
          metadata: { ...data },
        },
      });

      return policy;
    });
  }

  async approvePolicy(
    tenantId: string,
    actorId: string,
    policyVersion: string,
    approvalReference: string,
  ) {
    return this.prisma.$transaction(async (tx) => {
      const policy = await tx.auditLogRetentionPolicy.findUnique({ where: { tenantId } });
      if (!policy) {
        throw new Error('A retention policy draft must exist before it can be approved');
      }

      const approvedAt = new Date();
      const approvedPolicy = await tx.auditLogRetentionPolicy.update({
        where: { tenantId },
        data: {
          autoDeleteEnabled: true,
          policyVersion,
          approvalReference,
          approvedBy: actorId,
          approvedAt,
        },
      });

      await tx.auditLog.create({
        data: {
          tenantId,
          userId: actorId,
          action: 'RETENTION_POLICY_APPROVED',
          entityType: 'AUDIT_LOG_RETENTION_POLICY',
          entityId: policy.id,
          metadata: { policyVersion, approvalReference, approvedAt: approvedAt.toISOString() },
          gdprRelevant: true,
          soc2Relevant: true,
          expiresAt: this.getExpirationDate(
            approvedAt,
            Math.max(
              policy.defaultRetentionDays,
              policy.gdprRetentionDays,
              policy.soc2RetentionDays,
            ),
          ),
        },
      });

      return approvedPolicy;
    });
  }

  async calculateExpirationDate(
    tenantId: string,
    gdprRelevant: boolean,
    soc2Relevant: boolean,
  ): Promise<Date | null> {
    const policy = await this.getOrCreatePolicy(tenantId);

    if (
      !policy.autoDeleteEnabled ||
      !policy.policyVersion ||
      !policy.approvalReference ||
      !policy.approvedBy ||
      !policy.approvedAt
    ) {
      return null;
    }

    let retentionDays = policy.defaultRetentionDays;

    if (soc2Relevant) {
      retentionDays = Math.max(retentionDays, policy.soc2RetentionDays);
    }

    if (gdprRelevant) {
      retentionDays = Math.max(retentionDays, policy.gdprRetentionDays);
    }

    return this.getExpirationDate(new Date(), retentionDays);
  }

  private getExpirationDate(from: Date, retentionDays: number): Date {
    const expiresAt = new Date(from);
    expiresAt.setDate(expiresAt.getDate() + retentionDays);
    return expiresAt;
  }

  @Cron(CronExpression.EVERY_DAY_AT_2AM)
  async cleanupExpiredLogs() {
    this.logger.log('Starting audit log cleanup job');

    try {
      const policies = await this.prisma.auditLogRetentionPolicy.findMany({
        where: {
          autoDeleteEnabled: true,
          policyVersion: { not: null },
          approvalReference: { not: null },
          approvedBy: { not: null },
          approvedAt: { not: null },
        },
      });

      for (const policy of policies) {
        const now = new Date();
        const retentionDaysByClass = [
          { gdprRelevant: false, soc2Relevant: false, days: policy.defaultRetentionDays },
          {
            gdprRelevant: true,
            soc2Relevant: false,
            days: Math.max(policy.defaultRetentionDays, policy.gdprRetentionDays),
          },
          {
            gdprRelevant: false,
            soc2Relevant: true,
            days: Math.max(policy.defaultRetentionDays, policy.soc2RetentionDays),
          },
          {
            gdprRelevant: true,
            soc2Relevant: true,
            days: Math.max(
              policy.defaultRetentionDays,
              policy.gdprRetentionDays,
              policy.soc2RetentionDays,
            ),
          },
        ];
        const expiredByApprovedPolicy = retentionDaysByClass.map(({ days, ...classification }) => {
          const expiresBefore = new Date(now);
          expiresBefore.setDate(expiresBefore.getDate() - days);
          return { ...classification, timestamp: { lte: expiresBefore } };
        });
        const deleted = await this.prisma.$transaction(async (transaction) => {
          await transaction.$queryRaw(Prisma.sql`
            SELECT pg_advisory_xact_lock(hashtext(${policy.tenantId}), hashtext(${RETENTION_LOCK_NAMESPACE}))
          `);
          const activeHold = await transaction.privacyErasureSource.findFirst({
            where: {
              sourceKey: 'AuditLog',
              status: 'RETENTION_HOLD',
              request: { is: { tenantId: policy.tenantId } },
            },
            select: { id: true },
          });
          if (activeHold) {
            this.logger.warn('Audit log cleanup skipped for a tenant with an active retention hold');
            return 0;
          }

          const eligibleWhere: Prisma.AuditLogWhereInput = {
            tenantId: policy.tenantId,
            OR: expiredByApprovedPolicy,
          };
          const beforeCount = await transaction.auditLog.count({ where: eligibleWhere });
          if (beforeCount === 0) return 0;

          const result = await transaction.auditLog.deleteMany({ where: eligibleWhere });
          const afterCount = await transaction.auditLog.count({ where: eligibleWhere });
          if (afterCount !== beforeCount - result.count) {
            throw new Error('Audit log retention count reconciliation failed');
          }

          if (result.count > 0) {
            await transaction.auditLog.create({
              data: {
                tenantId: policy.tenantId,
                action: 'PRIVACY_AUDIT_LOG_RETENTION_PURGED',
                entityType: 'AuditLog',
                severity: AuditLogSeverity.WARNING,
                metadata: {
                  policyVersion: policy.policyVersion,
                  approvalReference: policy.approvalReference,
                  beforeCount,
                  deletedCount: result.count,
                  afterCount,
                  cutoffByClass: expiredByApprovedPolicy.map(({ gdprRelevant, soc2Relevant, timestamp }) => ({
                    gdprRelevant,
                    soc2Relevant,
                    cutoff: timestamp.lte.toISOString(),
                  })),
                } as Prisma.InputJsonValue,
                gdprRelevant: true,
                soc2Relevant: true,
              },
            });
          }
          return result.count;
        }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });

        if (deleted > 0) this.logger.log(`Deleted ${deleted} expired audit logs under approved policy ${policy.policyVersion}`);
      }

      this.logger.log('Audit log cleanup job completed');
    } catch (error: unknown) {
      recordAuditLogRetentionFailure();
      this.logger.error(
        `Audit log cleanup job failed: ${error instanceof Error ? error.message : 'Unknown error'}`,
      );
      throw error;
    }
  }

  async getRetentionStats(tenantId: string) {
    const policy = await this.getOrCreatePolicy(tenantId);

    const policyApproved =
      policy.autoDeleteEnabled &&
      Boolean(policy.policyVersion) &&
      Boolean(policy.approvalReference) &&
      Boolean(policy.approvedBy) &&
      Boolean(policy.approvedAt);
    const [total, expiringSoon, byCompliance] = await Promise.all([
      this.prisma.auditLog.count({
        where: { tenantId },
      }),
      policyApproved ? this.prisma.auditLog.count({
        where: {
          tenantId,
          expiresAt: {
            lte: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000), // 30 days
          },
        },
      }) : Promise.resolve(null),
      this.prisma.$queryRaw<any[]>`
        SELECT 
          "gdprRelevant",
          "soc2Relevant",
          COUNT(*) as count
        FROM "AuditLog"
        WHERE "tenantId" = ${tenantId}
        GROUP BY "gdprRelevant", "soc2Relevant"
      `,
    ]);

    return {
      policy,
      stats: {
        total,
        expiringSoon,
        byCompliance,
      },
    };
  }
}
