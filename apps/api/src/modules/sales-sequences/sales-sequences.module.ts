import { Module } from '@nestjs/common';
import { PrismaModule } from '../../prisma/prisma.module';
import { EmailMailboxModule } from '../email-mailbox/email-mailbox.module';
import { SalesSequencesInternalController } from './sales-sequences.controller';
import { SalesSequencesService } from './sales-sequences.service';
import { SalesSequencesEvents } from './sales-sequences.events';
import { TemporalOutboxModule } from '../temporal-outbox/temporal-outbox.module';

@Module({
  imports: [PrismaModule, EmailMailboxModule, TemporalOutboxModule],
  controllers: [SalesSequencesInternalController],
  providers: [SalesSequencesService, SalesSequencesEvents],
  exports: [SalesSequencesService],
})
export class SalesSequencesModule {}
