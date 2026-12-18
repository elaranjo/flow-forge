import { Module } from '@nestjs/common';
import { ActivityService } from './activity.service';
import { PrismaModule } from '../../prisma/prisma.module';
import { CustomerTimelineService } from './customer-timeline.service';

@Module({
  imports: [PrismaModule],
  providers: [ActivityService, CustomerTimelineService],
  exports: [ActivityService, CustomerTimelineService],
})
export class ActivityModule {}
