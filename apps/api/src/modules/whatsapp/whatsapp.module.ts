import { Module } from '@nestjs/common';
import { PrismaModule } from '../../prisma/prisma.module';
import { MessageSyncModule } from '../message-sync/message-sync.module';
import { WhatsAppService } from './whatsapp.service';
import { WhatsAppConnector } from './whatsapp.connector';
import { WhatsAppWebhookController } from './whatsapp.webhook.controller';

@Module({
  imports: [PrismaModule, MessageSyncModule],
  controllers: [WhatsAppWebhookController],
  providers: [WhatsAppService, WhatsAppConnector],
  exports: [WhatsAppService, WhatsAppConnector],
})
export class WhatsAppModule {}
