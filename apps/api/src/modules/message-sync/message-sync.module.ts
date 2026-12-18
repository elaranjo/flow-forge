import { Module } from '@nestjs/common';
import { MessageSyncService } from './message-sync.service';
import { MessageSyncController } from './message-sync.controller';
import { PrismaModule } from '../../prisma/prisma.module';
import { TelegramConnector } from '../telegram/telegram.connector';
import { WhatsAppConnector } from '../whatsapp/whatsapp.connector';
import { TwilioWhatsAppConnector } from '../twilio-whatsapp/twilio-whatsapp.connector';
import { InstagramConnector } from '../instagram/instagram.connector';
import { InstagramModule } from '../instagram/instagram.module';
import { ActivityModule } from '../activity/activity.module';

@Module({
  imports: [
    PrismaModule,
    InstagramModule,
    ActivityModule,
  ],
  controllers: [MessageSyncController],
  providers: [
    MessageSyncService,
    TelegramConnector,
    WhatsAppConnector,
    TwilioWhatsAppConnector,
    InstagramConnector,
  ],
  exports: [MessageSyncService],
})
export class MessageSyncModule {}
