import { Module } from '@nestjs/common';
import { TelegramService } from './telegram.service';
import { TelegramConnector } from './telegram.connector';
import { TelegramWebhookController } from './telegram.webhook.controller';
import { PrismaModule } from '../../prisma/prisma.module';
import { MessageSyncModule } from '../message-sync/message-sync.module';

@Module({
  imports: [PrismaModule, MessageSyncModule],
  controllers: [TelegramWebhookController],
  providers: [TelegramService, TelegramConnector],
  exports: [TelegramService, TelegramConnector],
})
export class TelegramModule {}
