import { Module } from '@nestjs/common';
import { PrismaModule } from '../../prisma/prisma.module';
import { ActivityModule } from '../activity/activity.module';
import { UserManagementModule } from '../user-management/user-management.module';
import { DealsService } from './deals.service';
import { DealImportController } from './deal-import.controller';
import { DealImportService } from './deal-import.service';

@Module({
  imports: [PrismaModule, ActivityModule, UserManagementModule],
  controllers: [DealImportController],
  providers: [DealsService, DealImportService],
  exports: [DealsService, DealImportService],
})
export class DealsModule {}
