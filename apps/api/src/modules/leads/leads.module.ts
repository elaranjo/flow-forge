import { Module } from '@nestjs/common';
import { PrismaModule } from '../../prisma/prisma.module';
import { ActivityModule } from '../activity/activity.module';
import { LeadsService } from './leads.service';
import { LeadImportService } from './leads.import.service';
import { JobsModule } from '../jobs/jobs.module';
import { LeadImportConsumer } from './lead-import.consumer';
import { NotificationsModule } from '../notifications/notifications.module';
import { LeadImportController } from './lead-import.controller';
import { LeadMergesService } from './lead-merges.service';
import { LeadExportsService } from './lead-exports.service';
import { LeadExportController } from './lead-export.controller';
import { LeadAssignmentService } from './lead-assignment.service';

@Module({
  imports: [PrismaModule, ActivityModule, JobsModule, NotificationsModule],
  controllers: [LeadImportController, LeadExportController],
  providers: [LeadsService, LeadImportService, LeadMergesService, LeadExportsService, LeadAssignmentService, LeadImportConsumer],
  exports: [LeadsService, LeadImportService, LeadMergesService, LeadExportsService, LeadAssignmentService],
})
export class LeadsModule {}
