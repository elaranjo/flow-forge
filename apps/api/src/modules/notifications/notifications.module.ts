import { Module } from '@nestjs/common';
import { NotificationsService } from './notifications.service';
import { NotificationEmailService } from './notification-email.service';
import { PrismaModule } from '../../prisma/prisma.module';
import { NotificationQueueConsumer } from './notification.queue.consumer';
import { EmailModule } from '../email/email.module';

@Module({
  imports: [PrismaModule, EmailModule],
  providers: [NotificationsService, NotificationEmailService, NotificationQueueConsumer],
  exports: [NotificationsService, NotificationEmailService],
})
export class NotificationsModule {}
