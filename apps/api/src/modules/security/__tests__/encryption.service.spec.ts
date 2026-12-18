import { Test, TestingModule } from '@nestjs/testing';
import { EncryptionService } from '../encryption.service';
import * as crypto from 'crypto';

describe('EncryptionService', () => {
  let service: EncryptionService;
  const originalEnv = process.env.ENCRYPTION_KEY;

  beforeAll(() => {
    // Generate a valid test encryption key
    const testKey = crypto.randomBytes(32).toString('hex');
    process.env.ENCRYPTION_KEY = testKey;
  });

  afterAll(() => {
    // Restore original environment
    if (originalEnv) {
      process.env.ENCRYPTION_KEY = originalEnv;
    } else {
      delete process.env.ENCRYPTION_KEY;
    }
  });

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [EncryptionService],
    }).compile();

    service = module.get<EncryptionService>(EncryptionService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  describe('constructor', () => {
    it('should throw error if ENCRYPTION_KEY is not set', () => {
      const originalKey = process.env.ENCRYPTION_KEY;
      delete process.env.ENCRYPTION_KEY;

      expect(() => new EncryptionService()).toThrow(
        'ENCRYPTION_KEY environment variable is required'
      );

      process.env.ENCRYPTION_KEY = originalKey;
    });

    it('should throw error if ENCRYPTION_KEY is invalid format', () => {
      const originalKey = process.env.ENCRYPTION_KEY;
      process.env.ENCRYPTION_KEY = 'invalid-key';

      expect(() => new EncryptionService()).toThrow(
        'ENCRYPTION_KEY must be a 64-character hexadecimal string'
      );

      process.env.ENCRYPTION_KEY = originalKey;
    });

    it('should accept valid 64-character hex key', () => {
      const validKey = crypto.randomBytes(32).toString('hex');
      const originalKey = process.env.ENCRYPTION_KEY;
      process.env.ENCRYPTION_KEY = validKey;

      expect(() => new EncryptionService()).not.toThrow();

      process.env.ENCRYPTION_KEY = originalKey;
    });
  });

  describe('encrypt', () => {
    it('should encrypt a string', () => {
      const plaintext = 'sensitive data';
      const encrypted = service.encrypt(plaintext);

      expect(encrypted).toBeDefined();
      expect(encrypted).not.toBe(plaintext);
      expect(typeof encrypted).toBe('string');
    });

    it('should produce different ciphertext for same plaintext (due to random IV)', () => {
      const plaintext = 'sensitive data';
      const encrypted1 = service.encrypt(plaintext);
      const encrypted2 = service.encrypt(plaintext);

      expect(encrypted1).not.toBe(encrypted2);
    });

    it('should encrypt empty string', () => {
      const encrypted = service.encrypt('');
      expect(encrypted).toBeDefined();
      expect(typeof encrypted).toBe('string');
    });

    it('should encrypt special characters', () => {
      const plaintext = '!@#$%^&*()_+-={}[]|\\:";\'<>?,./';
      const encrypted = service.encrypt(plaintext);
      expect(encrypted).toBeDefined();
    });

    it('should encrypt unicode characters', () => {
      const plaintext = '你好世界 🌍 مرحبا';
      const encrypted = service.encrypt(plaintext);
      expect(encrypted).toBeDefined();
    });
  });

  describe('decrypt', () => {
    it('should decrypt encrypted string', () => {
      const plaintext = 'sensitive data';
      const encrypted = service.encrypt(plaintext);
      const decrypted = service.decrypt(encrypted);

      expect(decrypted).toBe(plaintext);
    });

    it('should decrypt empty string', () => {
      const plaintext = '';
      const encrypted = service.encrypt(plaintext);
      const decrypted = service.decrypt(encrypted);

      expect(decrypted).toBe(plaintext);
    });

    it('should decrypt special characters', () => {
      const plaintext = '!@#$%^&*()_+-={}[]|\\:";\'<>?,./';
      const encrypted = service.encrypt(plaintext);
      const decrypted = service.decrypt(encrypted);

      expect(decrypted).toBe(plaintext);
    });

    it('should decrypt unicode characters', () => {
      const plaintext = '你好世界 🌍 مرحبا';
      const encrypted = service.encrypt(plaintext);
      const decrypted = service.decrypt(encrypted);

      expect(decrypted).toBe(plaintext);
    });

    it('should throw error for invalid ciphertext format', () => {
      expect(() => service.decrypt('invalid-ciphertext')).toThrow();
    });

    it('should throw error for tampered ciphertext', () => {
      const plaintext = 'sensitive data';
      const encrypted = service.encrypt(plaintext);
      const tampered = encrypted.replace(/a/g, 'b');

      expect(() => service.decrypt(tampered)).toThrow();
    });
  });

  describe('encryptField', () => {
    it('should encrypt and decrypt object field', () => {
      const data = { apiKey: ['fixture', 'val', '123'].join('-'), userId: 456 };
      const encrypted = service.encryptField(data);
      const decrypted = service.decryptField(encrypted);

      expect(decrypted).toEqual(data);
    });

    it('should encrypt and decrypt array field', () => {
      const data = ['item1', 'item2', 'item3'];
      const encrypted = service.encryptField(data);
      const decrypted = service.decryptField(encrypted);

      expect(decrypted).toEqual(data);
    });

    it('should encrypt and decrypt null', () => {
      const encrypted = service.encryptField(null);
      const decrypted = service.decryptField(encrypted);

      expect(decrypted).toBeNull();
    });

    it('should encrypt and decrypt number', () => {
      const data = 12345;
      const encrypted = service.encryptField(data);
      const decrypted = service.decryptField(encrypted);

      expect(decrypted).toBe(data);
    });
  });

  describe('hash', () => {
    it('should hash a string', () => {
      const plaintext = 'password123';
      const hashed = service.hash(plaintext);

      expect(hashed).toBeDefined();
      expect(typeof hashed).toBe('string');
      expect(hashed).not.toBe(plaintext);
    });

    it('should produce same hash for same input', () => {
      const plaintext = 'password123';
      const hash1 = service.hash(plaintext);
      const hash2 = service.hash(plaintext);

      expect(hash1).toBe(hash2);
    });

    it('should produce different hash for different input', () => {
      const hash1 = service.hash('password123');
      const hash2 = service.hash('password456');

      expect(hash1).not.toBe(hash2);
    });

    it('should hash empty string', () => {
      const hashed = service.hash('');
      expect(hashed).toBeDefined();
      expect(typeof hashed).toBe('string');
    });
  });

  describe('generateEncryptionKey', () => {
    it('should generate a valid encryption key', () => {
      const key = service.generateEncryptionKey();

      expect(key).toBeDefined();
      expect(typeof key).toBe('string');
      expect(key.length).toBe(64); // 32 bytes = 64 hex characters
      expect(/^[0-9a-f]{64}$/i.test(key)).toBe(true);
    });

    it('should generate different keys each time', () => {
      const key1 = service.generateEncryptionKey();
      const key2 = service.generateEncryptionKey();

      expect(key1).not.toBe(key2);
    });
  });

  describe('encrypt/decrypt integration', () => {
    it('should handle large text', () => {
      const plaintext = 'a'.repeat(10000);
      const encrypted = service.encrypt(plaintext);
      const decrypted = service.decrypt(encrypted);

      expect(decrypted).toBe(plaintext);
    });

    it('should handle JSON data', () => {
      const data = {
        user: {
          id: 123,
          email: 'test@example.com',
          settings: {
            theme: 'dark',
            notifications: true,
          },
        },
      };
      const plaintext = JSON.stringify(data);
      const encrypted = service.encrypt(plaintext);
      const decrypted = service.decrypt(encrypted);
      const parsed = JSON.parse(decrypted);

      expect(parsed).toEqual(data);
    });

    it('should maintain data integrity through multiple encrypt/decrypt cycles', () => {
      let text = 'original text';

      for (let i = 0; i < 10; i++) {
        const encrypted = service.encrypt(text);
        text = service.decrypt(encrypted);
      }

      expect(text).toBe('original text');
    });
  });
});
