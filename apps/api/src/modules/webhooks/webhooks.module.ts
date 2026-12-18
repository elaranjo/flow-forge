import { Module } from '@nestjs/common';
import { WebhooksService } from './webhooks.service';
import { WebhooksController } from './webhooks.controller';
import { PrismaModule } from '../../prisma/prisma.module';
import { WebhookQueueConsumer } from './webhook.queue.consumer';
import { UsersModule } from '../users/users.module';

@Module({
  imports: [PrismaModule, UsersModule],
  controllers: [WebhooksController],
  providers: [WebhooksService, WebhookQueueConsumer],
  exports: [WebhooksService],
})
export class WebhooksModule {}
