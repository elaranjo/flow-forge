import { Module } from '@nestjs/common';
import { ScheduleModule } from '@nestjs/schedule';
import { PrismaModule } from '../../prisma/prisma.module';
import { TemporalOutboxService } from './temporal-outbox.service';
import { TemporalOutboxController } from './temporal-outbox.controller';

@Module({
  imports: [PrismaModule, ScheduleModule.forRoot()],
  controllers: [TemporalOutboxController],
  providers: [TemporalOutboxService],
  exports: [TemporalOutboxService],
})
export class TemporalOutboxModule {}
