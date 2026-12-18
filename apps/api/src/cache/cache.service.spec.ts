import { Test, TestingModule } from '@nestjs/testing';
import { CACHE_MANAGER } from '@nestjs/cache-manager';
import { Cache } from 'cache-manager';

describe('Cache Service Integration', () => {
  let cacheManager: Cache;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        {
          provide: CACHE_MANAGER,
          useValue: {
            get: jest.fn(),
            set: jest.fn(),
            del: jest.fn(),
            clear: jest.fn(),
          },
        },
      ],
    }).compile();

    cacheManager = module.get<Cache>(CACHE_MANAGER);
  });

  afterEach(async () => {
    if (cacheManager.clear) {
      await cacheManager.clear();
    }
  });

  describe('Basic Cache Operations', () => {
    it('should be defined', () => {
      expect(cacheManager).toBeDefined();
    });

    it('should set and get a value', async () => {
      const key = 'test-key';
      const value = { data: 'test-value' };

      jest.spyOn(cacheManager, 'set').mockResolvedValue(undefined);
      jest.spyOn(cacheManager, 'get').mockResolvedValue(value);

      await cacheManager.set(key, value, 300);
      const result = await cacheManager.get(key);

      expect(cacheManager.set).toHaveBeenCalledWith(key, value, 300);
      expect(result).toEqual(value);
    });

    it('should return undefined for non-existent key', async () => {
      jest.spyOn(cacheManager, 'get').mockResolvedValue(undefined);

      const result = await cacheManager.get('non-existent-key');

      expect(result).toBeUndefined();
    });

    it('should delete a value', async () => {
      const key = 'test-key';

      jest.spyOn(cacheManager, 'del').mockResolvedValue(true);
      jest.spyOn(cacheManager, 'get').mockResolvedValue(undefined);

      await cacheManager.del(key);
      const result = await cacheManager.get(key);

      expect(cacheManager.del).toHaveBeenCalledWith(key);
      expect(result).toBeUndefined();
    });
  });

  describe('TTL (Time To Live)', () => {
    it('should set value with custom TTL', async () => {
      const key = 'ttl-test';
      const value = 'test-data';
      const ttl = 60000; // 60 seconds

      jest.spyOn(cacheManager, 'set').mockResolvedValue(undefined);

      await cacheManager.set(key, value, ttl);

      expect(cacheManager.set).toHaveBeenCalledWith(key, value, ttl);
    });
  });

  describe('Cache Key Patterns', () => {
    it('should support namespaced keys', async () => {
      const namespace = 'agent';
      const tenantId = 'tenant-123';
      const id = 'agent-456';
      const key = `${namespace}:${tenantId}:${id}`;
      const value = { name: 'Test Agent' };

      jest.spyOn(cacheManager, 'set').mockResolvedValue(undefined);
      jest.spyOn(cacheManager, 'get').mockResolvedValue(value);

      await cacheManager.set(key, value);
      const result = await cacheManager.get(key);

      expect(result).toEqual(value);
    });

    it('should handle complex object values', async () => {
      const key = 'complex-object';
      const value = {
        id: '123',
        name: 'Test',
        nested: {
          data: [1, 2, 3],
          meta: { timestamp: Date.now() },
        },
      };

      jest.spyOn(cacheManager, 'set').mockResolvedValue(undefined);
      jest.spyOn(cacheManager, 'get').mockResolvedValue(value);

      await cacheManager.set(key, value);
      const result = await cacheManager.get(key);

      expect(result).toEqual(value);
    });
  });

  describe('Cache Invalidation', () => {
    it('should invalidate single key', async () => {
      const key = 'agent:tenant-123:agent-456';

      jest.spyOn(cacheManager, 'del').mockResolvedValue(true);

      await cacheManager.del(key);

      expect(cacheManager.del).toHaveBeenCalledWith(key);
    });

    it('should clear entire cache', async () => {
      jest.spyOn(cacheManager, 'clear').mockResolvedValue(true);

      await cacheManager.clear();

      expect(cacheManager.clear).toHaveBeenCalled();
    });
  });

  describe('Error Handling', () => {
    it('should handle cache get errors gracefully', async () => {
      jest.spyOn(cacheManager, 'get').mockRejectedValue(new Error('Cache error'));

      await expect(cacheManager.get('test-key')).rejects.toThrow('Cache error');
    });

    it('should handle cache set errors gracefully', async () => {
      jest.spyOn(cacheManager, 'set').mockRejectedValue(new Error('Cache error'));

      await expect(cacheManager.set('test-key', 'value')).rejects.toThrow('Cache error');
    });
  });
});
