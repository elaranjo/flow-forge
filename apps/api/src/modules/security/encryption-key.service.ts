import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { EncryptionService } from './encryption.service';

@Injectable()
export class EncryptionKeyService {
  private readonly logger = new Logger(EncryptionKeyService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly encryptionService: EncryptionService,
  ) {}

  async getActiveKey(): Promise<{ version: number; keyHash: string } | null> {
    const key = await this.prisma.$queryRaw<Array<{ version: number; keyHash: string }>>`
      SELECT version, "keyHash"
      FROM "EncryptionKey"
      WHERE "isActive" = true
      ORDER BY version DESC
      LIMIT 1
    `;

    return key.length > 0 ? key[0] : null;
  }

  async createKey(version: number): Promise<void> {
    const keyId = this.encryptionService.generateEncryptionKey();
    const keyHash = this.encryptionService.hash(keyId);

    await this.prisma.$executeRaw`
      INSERT INTO "EncryptionKey" (id, version, "keyHash", "isActive", "createdAt")
      VALUES (gen_random_uuid()::text, ${version}, ${keyHash}, true, NOW())
    `;

    this.logger.log(`Created encryption key version ${version}`);
  }

  async rotateKey(tenantId: string): Promise<{ success: boolean; message: string }> {
    this.logger.log(`Starting key rotation for tenant ${tenantId}`);

    try {
      const currentKey = await this.getActiveKey();
      const newVersion = currentKey ? currentKey.version + 1 : 1;

      await this.createKey(newVersion);

      await this.reEncryptSensitiveData(tenantId);

      if (currentKey) {
        await this.prisma.$executeRaw`
          UPDATE "EncryptionKey"
          SET "isActive" = false, "rotatedAt" = NOW()
          WHERE version = ${currentKey.version}
        `;
      }

      this.logger.log(`Key rotation completed for tenant ${tenantId}`);

      await this.prisma.$executeRaw`
        INSERT INTO "AuditLog" (
          id, "tenantId", action, "entityType", "entityId", metadata, "timestamp", severity
        )
        VALUES (
          gen_random_uuid()::text,
          ${tenantId},
          'encryption.key_rotation',
          'SYSTEM',
          ${newVersion.toString()},
          ${JSON.stringify({ oldVersion: currentKey?.version, newVersion })}::jsonb,
          NOW(),
          'INFO'
        )
      `;

      return {
        success: true,
        message: `Key rotated successfully to version ${newVersion}`,
      };
    } catch (error) {
      this.logger.error('Key rotation failed', error);
      return {
        success: false,
        message: 'Key rotation failed',
      };
    }
  }

  private async reEncryptSensitiveData(tenantId: string): Promise<void> {
    this.logger.log('Re-encrypting sensitive data...');

    const tables = [
      { table: 'SSOProvider', fields: ['clientSecret', 'certificate', 'privateKey'] },
      { table: 'Tenant', fields: ['settings'] },
    ];

    for (const { table, fields } of tables) {
      for (const field of fields) {
        try {
          const records = await this.prisma.$queryRawUnsafe<Array<{ id: string; [key: string]: any }>>(
            `SELECT id, "${field}" FROM "${table}" WHERE "tenantId" = $1 AND "${field}" IS NOT NULL`,
            tenantId,
          );

          for (const record of records) {
            const encryptedValue = record[field];
            
            if (!encryptedValue || !this.encryptionService.isEncrypted(encryptedValue)) {
              continue;
            }

            try {
              const decrypted = this.encryptionService.decrypt(encryptedValue);
              const reEncrypted = this.encryptionService.encrypt(decrypted);

              await this.prisma.$executeRawUnsafe(
                `UPDATE "${table}" SET "${field}" = $1 WHERE id = $2`,
                reEncrypted,
                record.id,
              );
            } catch (error) {
              this.logger.warn(`Failed to re-encrypt ${table}.${field} for record ${record.id}`);
            }
          }

          this.logger.log(`Re-encrypted ${records.length} records in ${table}.${field}`);
        } catch (error) {
          this.logger.error(`Failed to re-encrypt ${table}.${field}`, error);
        }
      }
    }
  }

  async getKeyRotationHistory(limit: number = 10): Promise<Array<{
    version: number;
    isActive: boolean;
    createdAt: Date;
    rotatedAt: Date | null;
  }>> {
    const keys = await this.prisma.$queryRaw<Array<{
      version: number;
      isActive: boolean;
      createdAt: Date;
      rotatedAt: Date | null;
    }>>`
      SELECT version, "isActive", "createdAt", "rotatedAt"
      FROM "EncryptionKey"
      ORDER BY version DESC
      LIMIT ${limit}
    `;

    return keys;
  }

  async getEncryptionStats(tenantId: string): Promise<{
    totalEncryptedFields: number;
    lastRotation: Date | null;
    currentKeyVersion: number | null;
  }> {
    const activeKey = await this.getActiveKey();

    const ssoProviders = await this.prisma.$queryRaw<Array<{ count: bigint }>>`
      SELECT COUNT(*) as count
      FROM "SSOProvider"
      WHERE "tenantId" = ${tenantId}
        AND ("clientSecret" IS NOT NULL OR certificate IS NOT NULL OR "privateKey" IS NOT NULL)
    `;

    const totalEncryptedFields = Number(ssoProviders[0]?.count || 0);

    const lastRotationRecord = await this.prisma.$queryRaw<Array<{ rotatedAt: Date }>>`
      SELECT "rotatedAt"
      FROM "EncryptionKey"
      WHERE "rotatedAt" IS NOT NULL
      ORDER BY "rotatedAt" DESC
      LIMIT 1
    `;

    return {
      totalEncryptedFields,
      lastRotation: lastRotationRecord[0]?.rotatedAt || null,
      currentKeyVersion: activeKey?.version || null,
    };
  }
}
