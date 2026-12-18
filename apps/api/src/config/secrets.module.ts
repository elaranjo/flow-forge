import { Module, Global } from '@nestjs/common';
import { SecretsService } from './secrets.service';

/**
 * Global module for secrets management.
 * Provides SecretsService across the entire application.
 */
@Global()
@Module({
  providers: [SecretsService],
  exports: [SecretsService],
})
export class SecretsModule {}
