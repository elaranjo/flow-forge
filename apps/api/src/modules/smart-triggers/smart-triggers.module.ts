import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { SmartTriggersService } from './smart-triggers.service';
import { SmartTriggersRouter } from './smart-triggers.router';
import { PrismaService } from '../../prisma/prisma.service';

@Module({
  imports: [ConfigModule],
  providers: [SmartTriggersService, SmartTriggersRouter, PrismaService],
  exports: [SmartTriggersService, SmartTriggersRouter],
})
export class SmartTriggersModule {}
