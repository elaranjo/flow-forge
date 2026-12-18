import { Processor, WorkerHost } from '@nestjs/bullmq';
import { InjectQueue } from '@nestjs/bullmq';
import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { Job, Queue } from 'bullmq';
import { AnalyticsService } from '../../modules/analytics/analytics.service';
import { recordBullMqJobExecution } from '../../metrics/business-metrics';

@Processor('analytics')
export class ForecastSnapshotProcessor extends WorkerHost {
  private readonly logger = new Logger(ForecastSnapshotProcessor.name);

  constructor(private readonly analyticsService: AnalyticsService) {
    super();
  }

  async process(job: Job): Promise<{ created: number; alreadyCaptured: number }> {
    const startedAt = Date.now();
    try {
      if (job.name !== 'capture-weekly-forecast-snapshots') {
        throw new Error(`Unsupported analytics job: ${job.name}`);
      }
      const pruned = await this.analyticsService.pruneForecastSnapshots();
      const result = await this.analyticsService.captureForecastSnapshots();
      this.logger.log(`Forecast snapshots captured: ${result.created} created, ${result.alreadyCaptured} already captured, ${pruned} expired snapshots pruned`);
      recordBullMqJobExecution('analytics', 'success', Date.now() - startedAt);
      return result;
    } catch (error) {
      recordBullMqJobExecution('analytics', 'error', Date.now() - startedAt);
      throw error;
    }
  }
}

@Injectable()
export class ForecastSnapshotScheduler implements OnModuleInit {
  private readonly logger = new Logger(ForecastSnapshotScheduler.name);

  constructor(@InjectQueue('analytics') private readonly queue: Queue) {}

  async onModuleInit(): Promise<void> {
    await this.queue.upsertJobScheduler(
      'weekly-forecast-snapshots',
      { pattern: '0 0 * * 1', tz: 'UTC' },
      {
        name: 'capture-weekly-forecast-snapshots',
        data: {},
        opts: {
          attempts: 5,
          backoff: { type: 'exponential', delay: 60_000 },
          removeOnComplete: 50,
          removeOnFail: 200,
        },
      },
    );
    this.logger.log('Registered durable weekly forecast snapshot job');
  }
}
