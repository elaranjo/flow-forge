import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AuditLogsService } from './audit-logs.service';
import { AuditLogRetentionService } from './audit-log-retention.service';
import { AuditLogSIEMService } from './audit-log-siem.service';
import { AuditLogComplianceService } from './audit-log-compliance.service';
import { PrismaModule } from '../../prisma/prisma.module';

@Module({
  imports: [PrismaModule],
  providers: [
    AuditLogsService,
    AuditLogRetentionService,
    AuditLogSIEMService,
    AuditLogComplianceService,
  ],
  exports: [
    AuditLogsService,
    AuditLogRetentionService,
    AuditLogSIEMService,
    AuditLogComplianceService,
  ],
})
export class AuditLogsModule {}
