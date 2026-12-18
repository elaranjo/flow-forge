import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Cron, CronExpression } from '@nestjs/schedule';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { recordWorkflowLogRetentionFailure } from '../../metrics/business-metrics';

const RETENTION_LOCK_NAMESPACE = 'flowforge-retention:WorkflowExecutionLog';

@Injectable()
export class LogRetentionService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(LogRetentionService.name);
  private intervalId: NodeJS.Timeout | null = null;
  private readonly CHECK_INTERVAL_MS = 24 * 60 * 60 * 1000;
  private running = false;

  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
  ) {}

  onModuleInit(): void {
    void this.runScheduledCleanup();
    this.intervalId = setInterval(() => void this.runScheduledCleanup(), this.CHECK_INTERVAL_MS);
    this.logger.log('Workflow log retention scheduler initialized - running daily');
  }

  private async runScheduledCleanup(): Promise<void> {
    try {
      await this.cleanupOldLogs();
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      this.logger.error(`Scheduled workflow log retention failed: ${message}`);
    }
  }

  async cleanupOldLogs(now = new Date()): Promise<number> {
    if (this.running) return 0;
    this.running = true;

    try {
      const rawRetentionDays = this.configService.get<string | number>('LOG_RETENTION_DAYS');
      const retentionDays = Number(rawRetentionDays);
      const policyVersion = this.configService.get<string>('WORKFLOW_LOG_RETENTION_POLICY_VERSION')?.trim();
      const approvalReference = this.configService.get<string>('WORKFLOW_LOG_RETENTION_APPROVAL_REFERENCE')?.trim();
      if (!Number.isInteger(retentionDays) || retentionDays < 1 || retentionDays > 3650 || !policyVersion || !approvalReference) {
        this.logger.warn('Workflow log cleanup skipped: no approved, versioned retention policy is configured');
        return 0;
      }

      const cutoffDate = new Date(now.getTime() - retentionDays * 24 * 60 * 60 * 1000);
      const tenants = await this.prisma.tenant.findMany({ select: { id: true } });
      let totalDeleted = 0;

      for (const tenant of tenants) {
        const deleted = await this.prisma.$transaction(async (transaction) => {
          await transaction.$queryRaw(Prisma.sql`
            SELECT pg_advisory_xact_lock(hashtext(${tenant.id}), hashtext(${RETENTION_LOCK_NAMESPACE}))
          `);

          const activeHold = await transaction.privacyErasureSource.findFirst({
            where: {
              sourceKey: 'WorkflowExecutionLog',
              status: 'RETENTION_HOLD',
              request: { is: { tenantId: tenant.id } },
            },
            select: { id: true },
          });
          if (activeHold) {
            this.logger.warn('Workflow log cleanup skipped for a tenant with an active retention hold');
            return 0;
          }

          const eligibleWhere: Prisma.WorkflowExecutionLogWhereInput = {
            timestamp: { lt: cutoffDate },
            execution: {
              is: {
                workflow: { is: { tenantId: tenant.id } },
              },
            },
          };
          const beforeCount = await transaction.workflowExecutionLog.count({ where: eligibleWhere });
          if (beforeCount === 0) return 0;

          const result = await transaction.workflowExecutionLog.deleteMany({ where: eligibleWhere });
          const afterCount = await transaction.workflowExecutionLog.count({ where: eligibleWhere });
          if (afterCount !== beforeCount - result.count) {
            throw new Error('Workflow log retention count reconciliation failed');
          }

          if (result.count > 0) {
            await transaction.auditLog.create({
              data: {
                tenantId: tenant.id,
                action: 'PRIVACY_WORKFLOW_LOG_RETENTION_PURGED',
                entityType: 'WorkflowExecutionLog',
                severity: 'WARNING',
                metadata: {
                  policyVersion,
                  approvalReference,
                  retentionDays,
                  cutoff: cutoffDate.toISOString(),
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

      if (totalDeleted > 0) this.logger.log(`Deleted ${totalDeleted} workflow execution logs under policy ${policyVersion}`);
      return totalDeleted;
    } catch (error: unknown) {
      recordWorkflowLogRetentionFailure();
      const message = error instanceof Error ? error.message : 'Unknown error';
      this.logger.error(`Workflow log cleanup failed: ${message}`);
      throw error;
    } finally {
      this.running = false;
    }
  }

  onModuleDestroy(): void {
    if (this.intervalId) {
      clearInterval(this.intervalId);
      this.intervalId = null;
      this.logger.log('Workflow log retention scheduler stopped');
    }
  }
}
