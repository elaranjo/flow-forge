import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { RbacService } from './rbac.service';
import { RbacRouter } from './rbac.router';
import { ApiKeyService } from './api-key.service';
import { ApiKeyRouter } from './api-key.router';
import { PrismaService } from '../../prisma/prisma.service';

@Module({
  imports: [ConfigModule],
  providers: [RbacService, RbacRouter, ApiKeyService, ApiKeyRouter, PrismaService],
  exports: [RbacService, RbacRouter, ApiKeyService, ApiKeyRouter],
})
export class RbacModule {}
