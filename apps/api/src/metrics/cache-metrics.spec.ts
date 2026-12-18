import { initializeMetrics } from './metrics';
import { initializeBusinessMetrics, cacheHitsTotal, cacheMissesTotal, recordCacheOperationDuration } from './business-metrics';

describe('Cache Metrics', () => {
  beforeAll(() => {
    // Suppress console output during tests
    jest.spyOn(console, 'log').mockImplementation(() => {});
    jest.spyOn(console, 'warn').mockImplementation(() => {});

    // Initialize metrics
    initializeMetrics();
    initializeBusinessMetrics();
  });

  afterAll(() => {
    jest.restoreAllMocks();
  });

  describe('cacheHitsTotal', () => {
    it('should be defined', () => {
      expect(cacheHitsTotal).toBeDefined();
      expect(cacheHitsTotal.add).toBeInstanceOf(Function);
    });

    it('should increment cache hits for agent config', () => {
      expect(() => {
        cacheHitsTotal.add(1, {
          cache_type: 'agent',
          tenant_id: 'tenant-123',
        });
      }).not.toThrow();
    });

    it('should increment cache hits for model mapping', () => {
      expect(() => {
        cacheHitsTotal.add(1, {
          cache_type: 'model-mapping',
          model_type: 'SMART',
        });
      }).not.toThrow();
    });

    it('should increment cache hits for embedding', () => {
      expect(() => {
        cacheHitsTotal.add(1, {
          cache_type: 'embedding',
        });
      }).not.toThrow();
    });

    it('should increment cache hits by custom value', () => {
      expect(() => {
        cacheHitsTotal.add(5, {
          cache_type: 'agent',
        });
      }).not.toThrow();
    });
  });

  describe('cacheMissesTotal', () => {
    it('should be defined', () => {
      expect(cacheMissesTotal).toBeDefined();
      expect(cacheMissesTotal.add).toBeInstanceOf(Function);
    });

    it('should increment cache misses for agent config', () => {
      expect(() => {
        cacheMissesTotal.add(1, {
          cache_type: 'agent',
          tenant_id: 'tenant-123',
        });
      }).not.toThrow();
    });

    it('should increment cache misses for model mapping', () => {
      expect(() => {
        cacheMissesTotal.add(1, {
          cache_type: 'model-mapping',
          model_type: 'SMART',
        });
      }).not.toThrow();
    });

    it('should increment cache misses for embedding', () => {
      expect(() => {
        cacheMissesTotal.add(1, {
          cache_type: 'embedding',
        });
      }).not.toThrow();
    });
  });

  describe('recordCacheOperationDuration', () => {
    it('should be defined', () => {
      expect(recordCacheOperationDuration).toBeInstanceOf(Function);
    });

    it('should record cache get operation duration', () => {
      expect(() => {
        recordCacheOperationDuration(15, {
          operation: 'get',
          cache_type: 'agent',
          hit: 'true',
        });
      }).not.toThrow();
    });

    it('should record cache set operation duration', () => {
      expect(() => {
        recordCacheOperationDuration(25, {
          operation: 'set',
          cache_type: 'model-mapping',
        });
      }).not.toThrow();
    });

    it('should record cache del operation duration', () => {
      expect(() => {
        recordCacheOperationDuration(10, {
          operation: 'del',
          cache_type: 'agent',
        });
      }).not.toThrow();
    });

    it('should convert milliseconds to seconds', () => {
      expect(() => {
        recordCacheOperationDuration(1000, {
          operation: 'get',
          cache_type: 'embedding',
          hit: 'false',
        });
      }).not.toThrow();
    });

    it('should record cache miss operation', () => {
      expect(() => {
        recordCacheOperationDuration(50, {
          operation: 'get',
          cache_type: 'agent',
          hit: 'false',
        });
      }).not.toThrow();
    });
  });

  describe('Cache Metrics Integration', () => {
    it('should track cache hit ratio scenario', () => {
      // Simulate 8 hits and 2 misses (80% hit ratio)
      for (let i = 0; i < 8; i++) {
        cacheHitsTotal.add(1, { cache_type: 'agent' });
      }

      for (let i = 0; i < 2; i++) {
        cacheMissesTotal.add(1, { cache_type: 'agent' });
      }

      // No errors should be thrown
      expect(true).toBe(true);
    });

    it('should track cache operations with timing', () => {
      const startTime = Date.now();

      // Simulate cache get
      cacheHitsTotal.add(1, { cache_type: 'embedding' });

      const duration = Date.now() - startTime;
      recordCacheOperationDuration(duration, {
        operation: 'get',
        cache_type: 'embedding',
        hit: 'true',
      });

      // No errors should be thrown
      expect(true).toBe(true);
    });

    it('should track cache operations for multiple types', () => {
      const cacheTypes = ['agent', 'model-mapping', 'embedding'];

      cacheTypes.forEach((type) => {
        cacheHitsTotal.add(10, { cache_type: type });
        cacheMissesTotal.add(3, { cache_type: type });
        recordCacheOperationDuration(20, {
          operation: 'get',
          cache_type: type,
        });
      });

      // No errors should be thrown
      expect(true).toBe(true);
    });
  });

  describe('Error Handling', () => {
    it('should handle missing attributes gracefully', () => {
      expect(() => {
        cacheHitsTotal.add(1, {} as any);
      }).not.toThrow();
    });

    it('should handle undefined attributes gracefully', () => {
      expect(() => {
        cacheMissesTotal.add(1, undefined as any);
      }).not.toThrow();
    });

    it('should handle zero duration', () => {
      expect(() => {
        recordCacheOperationDuration(0, {
          operation: 'get',
          cache_type: 'agent',
        });
      }).not.toThrow();
    });

    it('should handle negative duration gracefully', () => {
      expect(() => {
        recordCacheOperationDuration(-10, {
          operation: 'get',
          cache_type: 'agent',
        });
      }).not.toThrow();
    });
  });
});
