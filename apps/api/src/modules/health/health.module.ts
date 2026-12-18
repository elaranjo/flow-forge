import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { HealthController } from './health.controller';
import { HealthService } from './health.service';
import { PrismaModule } from '../../prisma/prisma.module';

/**
 * Health Check Module
 *
 * Provides health monitoring endpoints for the application.
 * Checks connectivity and status of all critical dependencies.
 */
@Module({
  imports: [ConfigModule, PrismaModule],
  controllers: [HealthController],
  providers: [HealthService],
  exports: [HealthService],
})
export class HealthModule {}
