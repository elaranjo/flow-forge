import { Module } from '@nestjs/common';
import { PrismaModule } from '../../prisma/prisma.module';
import { AutomationsService } from './automations.service';
import { AutomationQueueConsumer } from './automation.queue.consumer';

@Module({
  imports: [PrismaModule],
  providers: [AutomationsService, AutomationQueueConsumer],
  exports: [AutomationsService],
})
export class AutomationsModule {}
