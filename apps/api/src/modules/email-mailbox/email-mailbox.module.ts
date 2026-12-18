import { Module } from '@nestjs/common';
import { PrismaModule } from '../../prisma/prisma.module';
import { EmailMailboxOAuthController } from './email-mailbox.controller';
import { EmailMailboxService } from './email-mailbox.service';
import { ActivityModule } from '../activity/activity.module';

@Module({
  imports: [PrismaModule, ActivityModule],
  controllers: [EmailMailboxOAuthController],
  providers: [EmailMailboxService],
  exports: [EmailMailboxService],
})
export class EmailMailboxModule {}
