import { Module } from '@nestjs/common';
import { PrismaModule } from '../../prisma/prisma.module';
import { UserManagementService } from './user-management.service';

@Module({
  imports: [PrismaModule],
  providers: [UserManagementService],
  exports: [UserManagementService],
})
export class UserManagementModule {}
