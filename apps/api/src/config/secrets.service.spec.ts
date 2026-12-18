import { Test, TestingModule } from '@nestjs/testing';
import { SecretsService } from './secrets.service';

describe('SecretsService', () => {
  let service: SecretsService;
  const originalEnv = process.env;

  beforeEach(async () => {
    // Reset environment
    process.env = { ...originalEnv };
    delete process.env.USE_SECRETS_MANAGER;

    const module: TestingModule = await Test.createTestingModule({
      providers: [SecretsService],
    }).compile();

    service = module.get<SecretsService>(SecretsService);
  });

  afterEach(() => {
    process.env = originalEnv;
    service.clearCache();
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  // ───────────────────────────────────────────────────────────────────────────
  // Environment Variable Mode
  // ───────────────────────────────────────────────────────────────────────────

  describe('Environment Variable Mode', () => {
    beforeEach(async () => {
      process.env.USE_SECRETS_MANAGER = 'false';
      await service.onModuleInit();
    });

    it('should fetch secret from environment variable', async () => {
      process.env.MY_SECRET = ['fixture', 'value', '123'].join('-');

      const value = await service.getSecret('MY_SECRET');

      expect(value).toBe(['fixture', 'value', '123'].join('-'));
    });

    it('should throw error when secret not found in environment', async () => {
      await expect(service.getSecret('NONEXISTENT_SECRET')).rejects.toThrow(
        'Secret "NONEXISTENT_SECRET" not found in environment variables'
      );
    });

    it('should cache secrets and return from cache on subsequent calls', async () => {
      process.env.CACHED_SECRET = 'cached-value';

      // First call
      const value1 = await service.getSecret('CACHED_SECRET');
      expect(value1).toBe('cached-value');

      // Change env var (should not affect cached value)
      process.env.CACHED_SECRET = 'new-value';

      // Second call (should return cached value)
      const value2 = await service.getSecret('CACHED_SECRET');
      expect(value2).toBe('cached-value'); // Still old value from cache
    });

    it('should refresh secret when cache is cleared', async () => {
      process.env.REFRESH_TEST = 'original';

      // First call
      const value1 = await service.getSecret('REFRESH_TEST');
      expect(value1).toBe('original');

      // Change value
      process.env.REFRESH_TEST = 'updated';

      // Clear cache
      service.clearCache();

      // Next call should get new value
      const value2 = await service.getSecret('REFRESH_TEST');
      expect(value2).toBe('updated');
    });

    it('should refresh specific secret with refreshSecret()', async () => {
      process.env.SPECIFIC_REFRESH = 'v1';

      const value1 = await service.getSecret('SPECIFIC_REFRESH');
      expect(value1).toBe('v1');

      process.env.SPECIFIC_REFRESH = 'v2';

      const value2 = await service.refreshSecret('SPECIFIC_REFRESH');
      expect(value2).toBe('v2');
    });
  });

  // ───────────────────────────────────────────────────────────────────────────
  // Cache Management
  // ───────────────────────────────────────────────────────────────────────────

  describe('Cache Management', () => {
    beforeEach(async () => {
      process.env.USE_SECRETS_MANAGER = 'false';
      await service.onModuleInit();
    });

    it('should respect custom cache TTL', async () => {
      process.env.TTL_TEST = 'value';

      // Cache for 100ms
      await service.getSecret('TTL_TEST', 100);

      // Wait for cache to expire
      await new Promise(resolve => setTimeout(resolve, 150));

      process.env.TTL_TEST = 'new-value';

      // Should fetch new value after TTL
      const value = await service.getSecret('TTL_TEST', 100);
      expect(value).toBe('new-value');
    });

    it('should return cache stats', async () => {
      process.env.SECRET1 = 'value1';
      process.env.SECRET2 = 'value2';

      await service.getSecret('SECRET1');
      await service.getSecret('SECRET2');

      const stats = service.getCacheStats();

      expect(stats.size).toBe(2);
      expect(stats.keys).toContain('SECRET1');
      expect(stats.keys).toContain('SECRET2');
    });

    it('should clear all cache entries', async () => {
      process.env.A = 'a';
      process.env.B = 'b';

      await service.getSecret('A');
      await service.getSecret('B');

      expect(service.getCacheStats().size).toBe(2);

      service.clearCache();

      expect(service.getCacheStats().size).toBe(0);
    });
  });

  // ───────────────────────────────────────────────────────────────────────────
  // AWS Secrets Manager Mode (Mock Test)
  // ───────────────────────────────────────────────────────────────────────────

  describe('AWS Secrets Manager Mode', () => {
    it('should initialize without AWS SDK when USE_SECRETS_MANAGER=false', async () => {
      process.env.USE_SECRETS_MANAGER = 'false';

      await service.onModuleInit();

      // Service should still work with env vars
      process.env.TEST = 'value';
      const value = await service.getSecret('TEST');
      expect(value).toBe('value');
    });

    it('should fall back to env vars when AWS SDK is not installed', async () => {
      process.env.USE_SECRETS_MANAGER = 'true';

      // This will fail to import AWS SDK and fall back
      await service.onModuleInit();

      // Should still work with env vars
      process.env.FALLBACK_TEST = 'fallback-value';
      const value = await service.getSecret('FALLBACK_TEST');
      expect(value).toBe('fallback-value');
    });
  });

  // ───────────────────────────────────────────────────────────────────────────
  // Edge Cases
  // ───────────────────────────────────────────────────────────────────────────

  describe('Edge Cases', () => {
    beforeEach(async () => {
      process.env.USE_SECRETS_MANAGER = 'false';
      await service.onModuleInit();
    });

    it('should handle empty string secret values', async () => {
      process.env.EMPTY_SECRET = '';

      await expect(service.getSecret('EMPTY_SECRET')).rejects.toThrow(
        'not found in environment variables'
      );
    });

    it('should handle secrets with special characters', async () => {
      const specialValue = 'abc!@#$%^&*()_+-=[]{}|;:\'",.<>?/`~';
      process.env.SPECIAL_CHARS = specialValue;

      const value = await service.getSecret('SPECIAL_CHARS');
      expect(value).toBe(specialValue);
    });

    it('should handle very long secret values', async () => {
      const longValue = 'x'.repeat(10000);
      process.env.LONG_SECRET = longValue;

      const value = await service.getSecret('LONG_SECRET');
      expect(value).toBe(longValue);
    });
  });
});
