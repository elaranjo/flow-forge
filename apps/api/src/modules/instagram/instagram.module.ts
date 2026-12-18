import { Module } from '@nestjs/common';
import { InstagramConnector } from './instagram.connector';
import { PrismaModule } from '../../prisma/prisma.module';

@Module({
  imports: [PrismaModule],
  providers: [InstagramConnector],
  exports: [InstagramConnector],
})
export class InstagramModule {}
