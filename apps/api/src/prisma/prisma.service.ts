import { Injectable, OnModuleInit, INestApplication } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { EncryptionService } from '../modules/security/encryption.service';
import { createEncryptionMiddleware } from '../modules/security/encryption.middleware';
import { createTenantIsolationExtension } from './tenant-isolation.extension';
import { prismaQueryMetricsExtension } from './prisma-query-metrics.extension';

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit {
  constructor() {
    const connectionString = process.env.DATABASE_URL;
    if (!connectionString) {
      throw new Error('DATABASE_URL is not defined. Set it before starting the API.');
    }

    const adapter = new PrismaPg({ connectionString });
    super({ adapter });

    const metricsClient = this.$extends(prismaQueryMetricsExtension);
    const encryptionKey = process.env.ENCRYPTION_KEY;
    if (encryptionKey) {
      const encryptionService = new EncryptionService();
      // `$extends` returns a new client; copy its own properties (model delegates,
      // $queryRaw/$executeRaw, etc.) onto `this` so the encryption middleware is
      // actually applied to the client injected across the app.
      Object.assign(this, metricsClient.$extends(createEncryptionMiddleware(encryptionService)));
    } else if (process.env.NODE_ENV === 'production') {
      throw new Error('ENCRYPTION_KEY is required in production');
    } else {
      Object.assign(this, metricsClient);
    }
  }

  /**
   * Returns a Prisma client instance scoped strictly to a given tenantId
   */
  forTenant(tenantId: string) {
    if (!tenantId) {
      throw new Error('Cannot create tenant-scoped Prisma client without a valid tenantId');
    }
    return this.$extends(createTenantIsolationExtension(tenantId));
  }

  async onModuleInit(): Promise<void> {
    await this.$connect();
  }

  async enableShutdownHooks(app: INestApplication): Promise<void> {
    (this as any).$on('beforeExit', async () => {
      await app.close();
    });
  }
}
