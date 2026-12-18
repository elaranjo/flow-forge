import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import { Queue } from 'bullmq';
import { updateBullMqQueueSnapshot } from '../metrics/business-metrics';

export enum MessagePriority {
  URGENT = 1,
  HIGH = 3,
  NORMAL = 5,
  LOW = 7,
  BACKGROUND = 10,
}

/**
 * Queue Service
 *
 * Manages background job queuing and queue metrics.
 */
@Injectable()
export class QueueService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(QueueService.name);
  private metricsRefreshTimer?: ReturnType<typeof setInterval>;
  private readonly metricsRefreshIntervalMs = 15_000;
  private lastMetricsWarningAt = 0;

  constructor(
    @InjectQueue('analytics')
    private readonly analyticsQueue: Queue,
  ) {}

  async onModuleInit(): Promise<void> {
    await this.refreshQueueMetrics();
    this.metricsRefreshTimer = setInterval(() => {
      void this.refreshQueueMetrics();
    }, this.metricsRefreshIntervalMs);
    this.metricsRefreshTimer.unref?.();
  }

  onModuleDestroy(): void {
    if (this.metricsRefreshTimer) clearInterval(this.metricsRefreshTimer);
  }

  private async refreshQueueMetrics(): Promise<void> {
    await this.refreshQueueMetric('analytics', this.analyticsQueue);
  }

  private async refreshQueueMetric(queueName: 'analytics', queue: Queue): Promise<void> {
    try {
      const counts = await queue.getJobCounts();
      updateBullMqQueueSnapshot(queueName, {
        healthy: true,
        counts: {
          waiting: counts.waiting,
          active: counts.active,
          completed: counts.completed,
          failed: counts.failed,
          delayed: counts.delayed,
          paused: counts.paused,
        },
      });
    } catch (error) {
      updateBullMqQueueSnapshot(queueName, { healthy: false });
      const now = Date.now();
      if (now - this.lastMetricsWarningAt >= 60_000) {
        this.lastMetricsWarningAt = now;
        this.logger.warn(`Unable to refresh BullMQ metrics for ${queueName}: ${error instanceof Error ? error.message : 'unknown error'}`);
      }
    }
  }

  async getQueueStats(): Promise<{
    waiting: number;
    active: number;
    completed: number;
    failed: number;
    delayed: number;
    paused: number;
  }> {
    const counts = await this.analyticsQueue.getJobCounts();

    return {
      waiting: counts.waiting || 0,
      active: counts.active || 0,
      completed: counts.completed || 0,
      failed: counts.failed || 0,
      delayed: counts.delayed || 0,
      paused: counts.paused || 0,
    };
  }
}
