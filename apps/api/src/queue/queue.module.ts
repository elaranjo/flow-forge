import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { QueueService } from './queue.service';
import { AnalyticsModule } from '../modules/analytics/analytics.module';
import { ForecastSnapshotProcessor, ForecastSnapshotScheduler } from './processors/forecast-snapshot.processor';

@Module({
  imports: [
    BullModule.registerQueue({ name: 'analytics' }),
    AnalyticsModule,
  ],
  providers: [ForecastSnapshotProcessor, ForecastSnapshotScheduler, QueueService],
  exports: [QueueService],
})
export class QueueModule {}
