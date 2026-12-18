import { Module } from '@nestjs/common';
import { PrismaModule } from '../../prisma/prisma.module';
import { PipelinesService } from './pipelines.service';

@Module({
  imports: [PrismaModule],
  providers: [PipelinesService],
  exports: [PipelinesService],
})
export class PipelinesModule {}
