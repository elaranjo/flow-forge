import { Module } from '@nestjs/common';
import { PrismaModule } from '../../prisma/prisma.module';
import { ServicesService } from './services.service';

@Module({
  imports: [PrismaModule],
  providers: [ServicesService],
  exports: [ServicesService],
})
export class ServicesModule {}
