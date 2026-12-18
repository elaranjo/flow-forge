import { Injectable, OnModuleInit, Logger } from '@nestjs/common';
import { WorkflowsService } from './workflows.service';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class AlertSchedulerService implements OnModuleInit {
  private readonly logger = new Logger(AlertSchedulerService.name);
  private intervalId: NodeJS.Timeout | null = null;
  private readonly CHECK_INTERVAL_MS = 5 * 60 * 1000; // 5 minutes

  constructor(
    private readonly workflowsService: WorkflowsService,
    private readonly prisma: PrismaService,
  ) {}

  onModuleInit() {
    this.startScheduler();
    this.logger.log('Alert scheduler initialized - checking every 5 minutes');
  }

  private startScheduler() {
    this.intervalId = setInterval(async () => {
      await this.checkAllAlerts();
    }, this.CHECK_INTERVAL_MS);
  }

  async checkAllAlerts() {
    try {
      this.logger.debug('Starting alert check cycle');

      // Get all active workflows
      const workflows = await this.prisma.workflow.findMany({
        where: {
          status: 'ACTIVE',
        },
        select: {
          id: true,
          tenantId: true,
          name: true,
        },
      });

      this.logger.debug(`Found ${workflows.length} workflows with active alerts`);

      for (const workflow of workflows) {
        try {
          const result = await this.workflowsService.checkAlerts({
            workflowId: workflow.id,
            tenantId: workflow.tenantId,
          });

          if (result.triggeredAlerts.length > 0) {
            this.logger.log(
              `Triggered ${result.triggeredAlerts.length} alert(s) for workflow: ${workflow.name}`,
            );
          }
        } catch (error: unknown) {
          const message = error instanceof Error ? error.message : 'Unknown error';
          this.logger.error(
            `Failed to check alerts for workflow ${workflow.id}: ${message}`,
          );
        }
      }

      this.logger.debug('Alert check cycle completed');
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      this.logger.error(`Alert scheduler error: ${message}`);
    }
  }

  onModuleDestroy() {
    if (this.intervalId) {
      clearInterval(this.intervalId);
      this.logger.log('Alert scheduler stopped');
    }
  }
}
