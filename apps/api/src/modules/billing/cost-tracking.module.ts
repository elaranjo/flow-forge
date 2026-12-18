import { Module } from '@nestjs/common';
import { PrismaModule } from '../../prisma/prisma.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { CostTrackingService } from './cost-tracking.service';

@Module({
  imports: [PrismaModule, NotificationsModule],
  providers: [CostTrackingService],
  exports: [CostTrackingService],
})
export class CostTrackingModule {}
