import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Cron, CronExpression } from '@nestjs/schedule';
import { CalendarSyncService } from './calendar-sync.service';

/**
 * Scheduler para tarefas automáticas de sincronização do calendário
 * 
 * Tarefas:
 * - Renovação de canais de webhook que estão próximos de expirar
 */
@Injectable()
export class CalendarSyncScheduler {
  private readonly logger = new Logger(CalendarSyncScheduler.name);

  constructor(
    private readonly syncService: CalendarSyncService,
    private readonly configService: ConfigService,
  ) {}

  /**
   * Renova canais de webhook que expiram em menos de 24 horas
   * Executa diariamente às 3h da manhã
   */
  @Cron(CronExpression.EVERY_DAY_AT_3AM)
  async renewExpiringChannels() {
    this.logger.log('Starting automatic channel renewal...');
    
    try {
      const result = await this.syncService.renewExpiringChannels();
      
      this.logger.log(
        `Channel renewal completed: ${result.renewed} channels renewed`
      );
      
      if (result.renewed > 0) {
        this.logger.log('All expiring channels have been successfully renewed');
      } else {
        this.logger.log('No channels needed renewal at this time');
      }
    } catch (error) {
      this.logger.error('Failed to renew channels:', error);
    }
  }

  /**
   * Limpa conflitos resolvidos antigos (opcional)
   * Executa semanalmente aos domingos às 2h da manhã
   */
  @Cron(CronExpression.EVERY_WEEK)
  async cleanupOldConflicts(now = new Date()): Promise<number> {
    this.logger.log('Starting cleanup of old resolved conflicts...');
    
    try {
      const rawRetentionDays = this.configService.get<string | number>('CALENDAR_CONFLICT_RETENTION_DAYS');
      const retentionDays = Number(rawRetentionDays);
      const policyVersion = this.configService.get<string>('CALENDAR_CONFLICT_RETENTION_POLICY_VERSION')?.trim();
      const approvalReference = this.configService.get<string>('CALENDAR_CONFLICT_RETENTION_APPROVAL_REFERENCE')?.trim();
      if (!Number.isInteger(retentionDays) || retentionDays < 1 || retentionDays > 3650 || !policyVersion || !approvalReference) {
        this.logger.warn('Calendar conflict cleanup skipped: no approved, versioned retention policy is configured');
        return 0;
      }

      const cutoff = new Date(now);
      cutoff.setDate(cutoff.getDate() - retentionDays);

      const result = await (this.syncService as any).prisma.calendarSyncConflict.deleteMany({
        where: {
          resolvedAt: {
            not: null,
            lt: cutoff,
          },
        },
      });

      this.logger.log(`Cleanup completed under approved policy ${policyVersion}: ${result.count} old conflicts removed`);
      return result.count;
    } catch (error) {
      this.logger.error('Failed to cleanup old conflicts:', error);
      return 0;
    }
  }
}
