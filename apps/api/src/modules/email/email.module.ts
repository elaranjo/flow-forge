import { Module } from '@nestjs/common';
import { PrismaModule } from '../../prisma/prisma.module';
import { ActivityModule } from '../activity/activity.module';
import { EmailService } from './email.service';
import { EmailQueueConsumer } from './email.queue.consumer';
import { ResendProvider } from './resend.provider';

@Module({
  imports: [PrismaModule, ActivityModule],
  providers: [EmailService, EmailQueueConsumer, ResendProvider],
  exports: [EmailService, ResendProvider],
})
export class EmailModule {}
