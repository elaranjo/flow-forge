import { Injectable } from '@nestjs/common';
import { z } from 'zod';
import { crmProtectedProcedure, createTRPCRouter } from '../../trpc/trpc';
import { EncryptionService } from './encryption.service';
import { EncryptionKeyService } from './encryption-key.service';

@Injectable()
export class SecurityRouter {
  constructor(
    private readonly encryptionService: EncryptionService,
    private readonly encryptionKeyService: EncryptionKeyService,
  ) {}

  router = createSecurityRouter(this.encryptionService, this.encryptionKeyService);
}

export function createSecurityRouter(
  encryptionService: EncryptionService,
  encryptionKeyService: EncryptionKeyService,
) {
  return createTRPCRouter({
    encryption: createTRPCRouter({
      getStatus: crmProtectedProcedure.query(async ({ ctx }) => {
        const stats = await encryptionKeyService.getEncryptionStats(ctx.tenant.id);
        const activeKey = await encryptionKeyService.getActiveKey();

        return {
          enabled: !!activeKey,
          currentKeyVersion: stats.currentKeyVersion,
          totalEncryptedFields: stats.totalEncryptedFields,
          lastRotation: stats.lastRotation,
        };
      }),

      rotateKey: crmProtectedProcedure
        .input(z.object({
          confirm: z.boolean(),
        }))
        .mutation(async ({ ctx, input }) => {
          if (!input.confirm) {
            throw new Error('Key rotation must be confirmed');
          }

          if (ctx.user.role !== 'ADMIN' && ctx.user.role !== 'ROOT') {
            throw new Error('Only admins can rotate encryption keys');
          }

          return await encryptionKeyService.rotateKey(ctx.tenant.id);
        }),

      getKeyHistory: crmProtectedProcedure
        .input(z.object({
          limit: z.number().min(1).max(50).optional().default(10),
        }))
        .query(async ({ input }) => {
          return await encryptionKeyService.getKeyRotationHistory(input.limit);
        }),

      getEncryptedFields: crmProtectedProcedure.query(async () => {
        return {
          fields: [
            {
              table: 'SSOProvider',
              field: 'clientSecret',
              description: 'OAuth2/OIDC client secret',
              encrypted: true,
            },
            {
              table: 'SSOProvider',
              field: 'certificate',
              description: 'SAML certificate',
              encrypted: true,
            },
            {
              table: 'SSOProvider',
              field: 'privateKey',
              description: 'SAML private key',
              encrypted: true,
            },
            {
              table: 'Tenant',
              field: 'settings',
              description: 'Tenant configuration (JSON)',
              encrypted: true,
            },
          ],
        };
      }),

      testEncryption: crmProtectedProcedure
        .input(z.object({
          plaintext: z.string(),
        }))
        .mutation(async ({ input }) => {
          const encrypted = encryptionService.encrypt(input.plaintext);
          const decrypted = encryptionService.decrypt(encrypted);

          return {
            success: decrypted === input.plaintext,
            encrypted,
            decrypted,
          };
        }),
    }),
  });
}
