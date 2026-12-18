import { CircuitBreakerService } from '../../common/circuit-breaker/circuit-breaker.service';

describe('Circuit Breaker Admin Functionality', () => {
  let circuitBreakerService: CircuitBreakerService;

  beforeEach(() => {
    circuitBreakerService = new CircuitBreakerService();
  });

  afterEach(() => {
    // Clean up all circuit breakers
    const stats = circuitBreakerService.getAll();
    stats.forEach(stat => circuitBreakerService.remove(stat.name));
  });

  // ───────────────────────────────────────────────────────────────────────────
  // List All Circuit Breakers (admin.circuitBreakers.list)
  // ───────────────────────────────────────────────────────────────────────────

  describe('List Circuit Breakers', () => {
    it('should return empty array when no circuit breakers exist', () => {
      const result = circuitBreakerService.getAll();
      expect(result).toEqual([]);
    });

    it('should return all circuit breaker stats', async () => {
      // Create some circuit breakers
      await circuitBreakerService.execute('test-resource-1', async () => 'result1');
      await circuitBreakerService.execute('test-resource-2', async () => 'result2');

      const result = circuitBreakerService.getAll();

      expect(result).toHaveLength(2);
      expect(result.map(s => s.name).sort()).toEqual([
        'test-resource-1',
        'test-resource-2',
      ]);
      expect(result[0].state).toBe('CLOSED');
      expect(result[0].stats).toBeDefined();
      expect(result[0].stats.successes).toBeGreaterThan(0);
    });

    it('should include circuit state and statistics', async () => {
      await circuitBreakerService.execute('stats-test', async () => ({
        data: 'test',
      }));

      const result = circuitBreakerService.getAll();

      expect(result[0]).toMatchObject({
        name: 'stats-test',
        state: 'CLOSED',
        stats: expect.objectContaining({
          fires: expect.any(Number),
          failures: expect.any(Number),
          successes: expect.any(Number),
          rejects: expect.any(Number),
          timeouts: expect.any(Number),
          fallbacks: expect.any(Number),
        }),
      });
    });
  });

  // ───────────────────────────────────────────────────────────────────────────
  // Get Single Circuit Breaker (admin.circuitBreakers.get)
  // ───────────────────────────────────────────────────────────────────────────

  describe('Get Single Circuit Breaker', () => {
    it('should return circuit breaker stats by name', async () => {
      await circuitBreakerService.execute('specific-resource', async () => 'result');

      const result = circuitBreakerService.get('specific-resource');

      expect(result).not.toBeNull();
      expect(result!.name).toBe('specific-resource');
      expect(result!.state).toBe('CLOSED');
      expect(result!.stats).toBeDefined();
    });

    it('should return null if circuit breaker not found', () => {
      const result = circuitBreakerService.get('non-existent');
      expect(result).toBeNull();
    });
  });

  // ───────────────────────────────────────────────────────────────────────────
  // Reset Single Circuit Breaker (admin.circuitBreakers.reset)
  // ───────────────────────────────────────────────────────────────────────────

  describe('Reset Circuit Breaker', () => {
    it('should reset circuit breaker to CLOSED state', async () => {
      const operation = jest.fn().mockRejectedValue(new Error('Failure'));

      // Open the circuit
      for (let i = 0; i < 15; i++) {
        try {
          await circuitBreakerService.execute('reset-test', operation, {
            timeout: 100,
            resetTimeout: 60000,
            errorThresholdPercentage: 50,
            volumeThreshold: 10,
          });
        } catch {
          // Expected
        }
      }

      // Verify circuit is open
      expect(circuitBreakerService.get('reset-test')!.state).toBe('OPEN');

      // Reset circuit breaker
      circuitBreakerService.reset('reset-test');

      // Verify circuit is now closed
      expect(circuitBreakerService.get('reset-test')!.state).toBe('CLOSED');
    }, 10000);

    it('should not throw when resetting non-existent circuit breaker', () => {
      // Should not throw
      expect(() => circuitBreakerService.reset('non-existent')).not.toThrow();
    });
  });

  // ───────────────────────────────────────────────────────────────────────────
  // Reset All Circuit Breakers (admin.circuitBreakers.resetAll)
  // ───────────────────────────────────────────────────────────────────────────

  describe('Reset All Circuit Breakers', () => {
    it('should reset all circuit breakers', async () => {
      const operation1 = jest.fn().mockRejectedValue(new Error('Error 1'));
      const operation2 = jest.fn().mockRejectedValue(new Error('Error 2'));

      // Open multiple circuits
      for (let i = 0; i < 15; i++) {
        try {
          await circuitBreakerService.execute('reset-all-1', operation1, {
            timeout: 100,
            resetTimeout: 60000,
            errorThresholdPercentage: 50,
            volumeThreshold: 10,
          });
        } catch {
          // Expected
        }
      }

      for (let i = 0; i < 15; i++) {
        try {
          await circuitBreakerService.execute('reset-all-2', operation2, {
            timeout: 100,
            resetTimeout: 60000,
            errorThresholdPercentage: 50,
            volumeThreshold: 10,
          });
        } catch {
          // Expected
        }
      }

      // Verify both are open
      expect(circuitBreakerService.get('reset-all-1')!.state).toBe('OPEN');
      expect(circuitBreakerService.get('reset-all-2')!.state).toBe('OPEN');

      // Reset all circuit breakers
      circuitBreakerService.resetAll();

      // Verify both are now closed
      expect(circuitBreakerService.get('reset-all-1')!.state).toBe('CLOSED');
      expect(circuitBreakerService.get('reset-all-2')!.state).toBe('CLOSED');
    }, 10000);

    it('should handle empty circuit breaker list', () => {
      // Should not throw
      expect(() => circuitBreakerService.resetAll()).not.toThrow();
    });
  });
});
