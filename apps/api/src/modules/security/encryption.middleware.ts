import { EncryptionService } from './encryption.service';
import { Logger } from '@nestjs/common';

const logger = new Logger('EncryptionMiddleware');

/**
 * Prisma 7 query extension for automatic encryption/decryption of sensitive fields.
 *
 * Encrypted fields (aligned to the actual Prisma schema):
 * - SSOProvider: clientSecret, cert
 */
export function createEncryptionMiddleware(encryptionService: EncryptionService) {
  const encryptEmailMailboxData = (data: any) => {
    if (!data || typeof data !== 'object') return;
    for (const field of ['accessToken', 'refreshToken']) {
      const value = data[field];
      if (typeof value === 'string' && value && !encryptionService.isEncrypted(value)) {
        data[field] = encryptionService.encrypt(value);
      }
    }
  };

  const decryptEmailMailbox = (mailbox: any) => {
    if (!mailbox) return;
    for (const field of ['accessToken', 'refreshToken']) {
      const value = mailbox[field];
      if (typeof value === 'string' && value && encryptionService.isEncrypted(value)) {
        try {
          mailbox[field] = encryptionService.decrypt(value);
        } catch (error) {
          logger.error(`Failed to decrypt mailbox ${field}`, error instanceof Error ? error.stack : String(error));
          mailbox[field] = null;
        }
      }
    }
  };

  return {
    query: {
      async $allOperations({ model, operation, args, query }: any) {
        if (model === 'SSOProvider' && (operation === 'create' || operation === 'update')) {
          const data = args.data;
          if (data) {
            if (data.clientSecret && typeof data.clientSecret === 'string') {
              if (!encryptionService.isEncrypted(data.clientSecret)) {
                data.clientSecret = encryptionService.encrypt(data.clientSecret);
              }
            }
            if (data.cert && typeof data.cert === 'string') {
              if (!encryptionService.isEncrypted(data.cert)) {
                data.cert = encryptionService.encrypt(data.cert);
              }
            }
          }
        }

        if (model === 'EmailMailbox') {
          if (['create', 'update', 'updateMany'].includes(operation)) {
            encryptEmailMailboxData(args.data);
          } else if (operation === 'createMany') {
            const rows = Array.isArray(args.data) ? args.data : [args.data];
            rows.forEach(encryptEmailMailboxData);
          } else if (operation === 'upsert') {
            encryptEmailMailboxData(args.create);
            encryptEmailMailboxData(args.update);
          }
        }

        const result = await query(args);

        if (
          model === 'SSOProvider' &&
          (operation === 'findUnique' || operation === 'findFirst' || operation === 'findMany')
        ) {
          const decryptProvider = (provider: any) => {
            if (!provider) return;

            if (provider.clientSecret && encryptionService.isEncrypted(provider.clientSecret)) {
              try {
                provider.clientSecret = encryptionService.decrypt(provider.clientSecret);
              } catch (error) {
                logger.error('Failed to decrypt clientSecret', error instanceof Error ? error.stack : String(error));
                provider.clientSecret = null;
              }
            }

            if (provider.cert && encryptionService.isEncrypted(provider.cert)) {
              try {
                provider.cert = encryptionService.decrypt(provider.cert);
              } catch (error) {
                logger.error('Failed to decrypt cert', error instanceof Error ? error.stack : String(error));
                provider.cert = null;
              }
            }
          };

          if (Array.isArray(result)) {
            result.forEach(decryptProvider);
          } else {
            decryptProvider(result);
          }
        }

        if (
          model === 'EmailMailbox' &&
          ['findUnique', 'findFirst', 'findMany', 'create', 'update', 'upsert'].includes(operation)
        ) {
          if (Array.isArray(result)) {
            result.forEach(decryptEmailMailbox);
          } else {
            decryptEmailMailbox(result);
          }
        }

        return result;
      },
    },
  };
}
