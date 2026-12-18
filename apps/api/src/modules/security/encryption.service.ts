import { Injectable, Logger } from '@nestjs/common';
import * as crypto from 'crypto';

@Injectable()
export class EncryptionService {
  private readonly logger = new Logger(EncryptionService.name);
  private readonly algorithm = 'aes-256-gcm';
  private readonly keyLength = 32;
  private readonly ivLength = 16;
  private readonly tagLength = 16;
  private readonly saltLength = 32;
  private readonly masterKey: Buffer;

  constructor() {
    const key = process.env.ENCRYPTION_KEY;
    if (!key) {
      throw new Error(
        'ENCRYPTION_KEY environment variable is required for data encryption.\n' +
        'Generate a secure key with: node -e "console.log(require(\'crypto\').randomBytes(32).toString(\'hex\'))"'
      );
    }

    // Validate key format (must be 64 hex characters = 32 bytes)
    if (!/^[0-9a-f]{64}$/i.test(key)) {
      throw new Error(
        'ENCRYPTION_KEY must be a 64-character hexadecimal string (32 bytes).\n' +
        'Generate one with: node -e "console.log(require(\'crypto\').randomBytes(32).toString(\'hex\'))"'
      );
    }

    this.masterKey = Buffer.from(key, 'hex');
  }

  private getMasterKey(): Buffer {
    return this.masterKey;
  }

  private deriveKey(salt: Buffer): Buffer {
    const masterKey = this.getMasterKey();
    return crypto.pbkdf2Sync(masterKey, salt, 100000, this.keyLength, 'sha256');
  }

  encrypt(plaintext: string): string {
    try {
      const salt = crypto.randomBytes(this.saltLength);
      const key = this.deriveKey(salt);
      const iv = crypto.randomBytes(this.ivLength);

      const cipher = crypto.createCipheriv(this.algorithm, key, iv);

      let encrypted = cipher.update(plaintext, 'utf8', 'hex');
      encrypted += cipher.final('hex');

      const tag = cipher.getAuthTag();

      return `${salt.toString('hex')}:${iv.toString('hex')}:${tag.toString('hex')}:${encrypted}`;
    } catch (error) {
      this.logger.error('Encryption failed', error);
      throw new Error('Failed to encrypt data');
    }
  }

  decrypt(ciphertext: string): string {
    try {
      const parts = ciphertext.split(':');
      if (parts.length !== 4) {
        throw new Error('Invalid ciphertext format');
      }

      const [saltHex, ivHex, tagHex, encrypted] = parts;

      const salt = Buffer.from(saltHex, 'hex');
      const key = this.deriveKey(salt);
      const iv = Buffer.from(ivHex, 'hex');
      const tag = Buffer.from(tagHex, 'hex');

      const decipher = crypto.createDecipheriv(this.algorithm, key, iv);
      decipher.setAuthTag(tag);

      let decrypted = decipher.update(encrypted, 'hex', 'utf8');
      decrypted += decipher.final('utf8');

      return decrypted;
    } catch (error) {
      this.logger.error('Decryption failed', error);
      throw new Error('Failed to decrypt data');
    }
  }

  encryptField(value: any): string {
    if (value === null || value === undefined) {
      return value;
    }
    return this.encrypt(JSON.stringify(value));
  }

  decryptField<T>(encrypted: string): T {
    if (encrypted === null || encrypted === undefined) {
      return encrypted;
    }
    try {
      return JSON.parse(this.decrypt(encrypted));
    } catch (error) {
      this.logger.error('Field decryption failed', error);
      throw new Error('Failed to decrypt field');
    }
  }

  hash(value: string): string {
    return crypto.createHash('sha256').update(value).digest('hex');
  }

  hashWithSalt(value: string, salt?: string): { hash: string; salt: string } {
    const useSalt = salt || crypto.randomBytes(16).toString('hex');
    const hash = crypto.pbkdf2Sync(value, useSalt, 100000, 64, 'sha512').toString('hex');
    return { hash, salt: useSalt };
  }

  verifyHash(value: string, hash: string, salt: string): boolean {
    const { hash: computedHash } = this.hashWithSalt(value, salt);
    return crypto.timingSafeEqual(Buffer.from(hash), Buffer.from(computedHash));
  }

  generateEncryptionKey(): string {
    return crypto.randomBytes(32).toString('hex');
  }

  isEncrypted(value: string): boolean {
    if (!value || typeof value !== 'string') {
      return false;
    }
    const parts = value.split(':');
    return parts.length === 4;
  }
}
