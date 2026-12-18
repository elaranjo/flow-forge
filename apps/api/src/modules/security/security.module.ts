import { Module } from '@nestjs/common';
import { EncryptionService } from './encryption.service';
import { EncryptionKeyService } from './encryption-key.service';
import { SecurityRouter } from './security.router';
import { PrismaModule } from '../../prisma/prisma.module';

@Module({
  imports: [PrismaModule],
  providers: [
    EncryptionService,
    EncryptionKeyService,
    SecurityRouter,
  ],
  exports: [
    EncryptionService,
    EncryptionKeyService,
  ],
})
export class SecurityModule {}
