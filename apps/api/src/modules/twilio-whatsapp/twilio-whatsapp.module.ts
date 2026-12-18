import { Module } from '@nestjs/common';
import { PrismaModule } from '../../prisma/prisma.module';
import { MessageSyncModule } from '../message-sync/message-sync.module';
import { TwilioWhatsAppService } from './twilio-whatsapp.service';
import { TwilioWhatsAppConnector } from './twilio-whatsapp.connector';
import { TwilioWhatsAppWebhookController } from './twilio-whatsapp.webhook.controller';

@Module({
  imports: [PrismaModule, MessageSyncModule],
  controllers: [TwilioWhatsAppWebhookController],
  providers: [TwilioWhatsAppService, TwilioWhatsAppConnector],
  exports: [TwilioWhatsAppService, TwilioWhatsAppConnector],
})
export class TwilioWhatsAppModule {}
