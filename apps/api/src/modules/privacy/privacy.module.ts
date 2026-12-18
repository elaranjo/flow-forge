import { Module } from '@nestjs/common';
import { ScheduleModule } from '@nestjs/schedule';
import { PrismaModule } from '../../prisma/prisma.module';
import { AuthModule } from '../auth/auth.module';
import { SecurityModule } from '../security/security.module';
import { PrivacyExportController } from './privacy-export.controller';
import { PrivacyExportService } from './privacy-export.service';
import { PrivacyErasureController } from './privacy-erasure.controller';
import { PrivacyErasureService } from './privacy-erasure.service';
import { MessageRetentionService } from './message-retention.service';

@Module({
  imports: [PrismaModule, AuthModule, SecurityModule, ScheduleModule.forRoot()],
  controllers: [PrivacyExportController, PrivacyErasureController],
  providers: [PrivacyExportService, PrivacyErasureService, MessageRetentionService],
  exports: [PrivacyExportService, PrivacyErasureService],
})
export class PrivacyModule {}
