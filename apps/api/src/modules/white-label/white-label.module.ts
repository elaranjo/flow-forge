import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { WhiteLabelService } from './white-label.service';
import { WhiteLabelRouter } from './white-label.router';
import { PrismaService } from '../../prisma/prisma.service';

@Module({
  imports: [ConfigModule],
  providers: [WhiteLabelService, WhiteLabelRouter, PrismaService],
  exports: [WhiteLabelService, WhiteLabelRouter],
})
export class WhiteLabelModule {}
