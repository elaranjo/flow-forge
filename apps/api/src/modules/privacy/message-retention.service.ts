import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { Prisma } from '@prisma/client';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../prisma/prisma.service';
import { recordMessageRetentionFailure } from '../../metrics/business-metrics';

const RETENTION_LOCK_NAMESPACE = 'flowforge-retention:Message';

@Injectable()
export class MessageRetentionService {
  private readonly logger = new Logger(MessageRetentionService.name);
  private running = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {}

  @Cron(CronExpression.EVERY_DAY_AT_2AM)
  async cleanupExpiredMessages(now = new Date()): Promise<number> {
    if (this.running) return 0;
    this.running = true;

    try {
      const retentionDays = Number(this.config.get<string | number>('MESSAGE_RETENTION_DAYS'));
      const policyVersion = this.config.get<string>('MESSAGE_RETENTION_POLICY_VERSION')?.trim();
      const approvalReference = this.config.get<string>('MESSAGE_RETENTION_POLICY_APPROVAL_REFERENCE')?.trim();
      if (!Number.isInteger(retentionDays) || retentionDays < 1 || retentionDays > 3650 || !policyVersion || !approvalReference) {
        this.logger.warn('Message retention skipped: no approved, versioned retention policy is configured');
        return 0;
      }

      const cutoff = new Date(now.getTime() - retentionDays * 24 * 60 * 60 * 1000);
      const tenants = await this.prisma.tenant.findMany({ select: { id: true } });
      let totalDeleted = 0;

      for (const tenant of tenants) {
        const deleted = await this.prisma.$transaction(async (transaction) => {
          await transaction.$queryRaw(Prisma.sql`
            SELECT pg_advisory_xact_lock(hashtext(${tenant.id}), hashtext(${RETENTION_LOCK_NAMESPACE}))
          `);

          const activeHold = await transaction.privacyErasureSource.findFirst({
            where: {
              sourceKey: 'Message',
              status: 'RETENTION_HOLD',
              request: { is: { tenantId: tenant.id } },
            },
            select: { id: true },
          });
          if (activeHold) {
            this.logger.warn(`Message retention skipped for tenant ${tenant.id}: an active retention hold exists`);
            return 0;
          }

          const eligibleWhere: Prisma.MessageWhereInput = {
            tenantId: tenant.id,
            createdAt: { lt: cutoff },
            attachments: { none: {} },
            conversation: {
              is: {
                tenantId: tenant.id,
                status: 'CLOSED',
                attachments: { none: {} },
              },
            },
          };
          const beforeCount = await transaction.message.count({ where: eligibleWhere });
          if (beforeCount === 0) return 0;

          const result = await transaction.message.deleteMany({ where: eligibleWhere });
          const afterCount = await transaction.message.count({ where: eligibleWhere });
          if (afterCount !== beforeCount - result.count) {
            throw new Error('Message retention count reconciliation failed');
          }

          if (result.count > 0) {
            await transaction.auditLog.create({
              data: {
                tenantId: tenant.id,
                action: 'PRIVACY_MESSAGE_RETENTION_PURGED',
                entityType: 'Message',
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

      if (totalDeleted > 0) this.logger.log(`Purged ${totalDeleted} expired messages under policy ${policyVersion}`);
      return totalDeleted;
    } catch (error: unknown) {
      recordMessageRetentionFailure();
      const message = error instanceof Error ? error.message : 'Unknown error';
      this.logger.error(`Message retention failed: ${message}`);
      throw error;
    } finally {
      this.running = false;
    }
  }
}
