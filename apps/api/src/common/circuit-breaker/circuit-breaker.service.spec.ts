import { Test, TestingModule } from '@nestjs/testing';
import { CircuitBreakerService } from './circuit-breaker.service';

describe('CircuitBreakerService', () => {
  let service: CircuitBreakerService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [CircuitBreakerService],
    }).compile();

    service = module.get<CircuitBreakerService>(CircuitBreakerService);
  });

  afterEach(() => {
    // Clean up all circuit breakers to prevent Jest hanging
    const allStats = service.getAll();
    allStats.forEach(stat => service.remove(stat.name));
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  // ───────────────────────────────────────────────────────────────────────────
  // Basic Circuit Breaker Behavior
  // ───────────────────────────────────────────────────────────────────────────

  describe('Basic Circuit Breaker Behavior', () => {
    it('should execute operation successfully when circuit is closed', async () => {
      const operation = jest.fn().mockResolvedValue('success');

      const result = await service.execute('test-resource', operation);

      expect(result).toBe('success');
      expect(operation).toHaveBeenCalledTimes(1);
    });

    it('should create separate circuit breakers for different resources', async () => {
      const operation1 = jest.fn().mockResolvedValue('result1');
      const operation2 = jest.fn().mockResolvedValue('result2');

      await service.execute('resource-1', operation1);
      await service.execute('resource-2', operation2);

      const stats = service.getAll();
      expect(stats).toHaveLength(2);
      expect(stats.map(s => s.name).sort()).toEqual(['resource-1', 'resource-2']);
    });

    it('should reuse existing circuit breaker for same resource', async () => {
      const operation1 = jest.fn().mockResolvedValue('result1');
      const operation2 = jest.fn().mockResolvedValue('result2');

      await service.execute('same-resource', operation1);
      await service.execute('same-resource', operation2);

      const stats = service.getAll();
      expect(stats).toHaveLength(1);
      expect(stats[0].name).toBe('same-resource');
      expect(stats[0].stats.fires).toBe(2); // Two executions through same breaker
    });

    it('should bypass circuit breaker when disabled', async () => {
      const operation = jest.fn().mockResolvedValue('success');

      const result = await service.execute('test-resource', operation, {
        enabled: false,
      });

      expect(result).toBe('success');
      expect(operation).toHaveBeenCalledTimes(1);

      // Circuit breaker should not be created
      const stats = service.getAll();
      expect(stats).toHaveLength(0);
    });
  });

  // ───────────────────────────────────────────────────────────────────────────
  // Circuit Opening (Failure Threshold)
  // ───────────────────────────────────────────────────────────────────────────

  describe('Circuit Opening', () => {
    it('should open circuit after error threshold is reached', async () => {
      const operation = jest.fn().mockRejectedValue(new Error('Service error'));

      // Execute multiple times to reach threshold
      // Default: errorThresholdPercentage: 50%, volumeThreshold: 10
      // Need at least 10 requests with >50% failures
      for (let i = 0; i < 15; i++) {
        try {
          await service.execute('failing-resource', operation, {
            timeout: 100,
            resetTimeout: 1000,
            errorThresholdPercentage: 50,
            volumeThreshold: 10,
          });
        } catch {
          // Expected to fail
        }
      }

      const stats = service.get('failing-resource');
      expect(stats).not.toBeNull();
      expect(stats!.state).toBe('OPEN');
      expect(stats!.stats.failures).toBeGreaterThan(0);
    }, 10000);

    it('should reject requests immediately when circuit is open', async () => {
      const operation = jest.fn().mockRejectedValue(new Error('Service error'));

      // Open the circuit
      for (let i = 0; i < 15; i++) {
        try {
          await service.execute('reject-test', operation, {
            timeout: 100,
            resetTimeout: 5000,
            errorThresholdPercentage: 50,
            volumeThreshold: 10,
          });
        } catch {
          // Expected to fail
        }
      }

      const statsBefore = service.get('reject-test');
      expect(statsBefore!.state).toBe('OPEN');

      const callsBefore = operation.mock.calls.length;

      // Try to execute again - should be rejected without calling operation
      try {
        await service.execute('reject-test', operation, {
          timeout: 100,
          resetTimeout: 5000,
        });
      } catch (error: any) {
        // Circuit should reject
        expect(error.message).toContain('Breaker is open');
      }

      const statsAfter = service.get('reject-test');
      expect(statsAfter!.stats.rejects).toBeGreaterThan(0);

      // Operation should not have been called again (circuit rejected it)
      const callsAfter = operation.mock.calls.length;
      expect(callsAfter).toBe(callsBefore);
    }, 10000);
  });

  // ───────────────────────────────────────────────────────────────────────────
  // Circuit Recovery (Half-Open → Closed)
  // ───────────────────────────────────────────────────────────────────────────

  describe('Circuit Recovery', () => {
    it('should transition to half-open after reset timeout', async () => {
      let shouldFail = true;
      const operation = jest.fn().mockImplementation(async () => {
        if (shouldFail) {
          throw new Error('Service error');
        }
        return 'success';
      });

      // Open the circuit
      for (let i = 0; i < 15; i++) {
        try {
          await service.execute('recovery-test', operation, {
            timeout: 100,
            resetTimeout: 500, // Short reset timeout for testing
            errorThresholdPercentage: 50,
            volumeThreshold: 10,
          });
        } catch {
          // Expected to fail
        }
      }

      expect(service.get('recovery-test')!.state).toBe('OPEN');

      // Wait for reset timeout
      await new Promise(resolve => setTimeout(resolve, 600));

      // Fix the service
      shouldFail = false;

      // Next request should transition to half-open, then succeed and close
      const result = await service.execute('recovery-test', operation, {
        timeout: 100,
        resetTimeout: 500,
      });

      expect(result).toBe('success');

      // Circuit should be closed after successful test request
      const stats = service.get('recovery-test');
      expect(stats!.state).toBe('CLOSED');
    }, 15000);
  });

  // ───────────────────────────────────────────────────────────────────────────
  // Timeout Handling
  // ───────────────────────────────────────────────────────────────────────────

  describe('Timeout Handling', () => {
    it('should timeout slow operations', async () => {
      const operation = jest.fn().mockImplementation(
        () => new Promise(resolve => setTimeout(resolve, 5000))
      );

      await expect(
        service.execute('timeout-test', operation, {
          timeout: 100, // 100ms timeout
          volumeThreshold: 1,
        })
      ).rejects.toThrow();

      const stats = service.get('timeout-test');
      expect(stats!.stats.timeouts).toBeGreaterThan(0);
    });

    it('should not timeout fast operations', async () => {
      const operation = jest.fn().mockImplementation(async () => {
        await new Promise(resolve => setTimeout(resolve, 50));
        return 'success';
      });

      const result = await service.execute('no-timeout-test', operation, {
        timeout: 200,
      });

      expect(result).toBe('success');
      expect(operation).toHaveBeenCalledTimes(1);
    });
  });

  // ───────────────────────────────────────────────────────────────────────────
  // Statistics and Monitoring
  // ───────────────────────────────────────────────────────────────────────────

  describe('Statistics and Monitoring', () => {
    it('should track successful executions', async () => {
      const operation = jest.fn().mockResolvedValue('success');

      for (let i = 0; i < 5; i++) {
        await service.execute('stats-test', operation);
      }

      const stats = service.get('stats-test');
      expect(stats).not.toBeNull();
      expect(stats!.stats.fires).toBe(5);
      expect(stats!.stats.successes).toBe(5);
      expect(stats!.stats.failures).toBe(0);
    });

    it('should track failures', async () => {
      const operation = jest.fn().mockRejectedValue(new Error('Error'));

      for (let i = 0; i < 3; i++) {
        try {
          await service.execute('failure-stats-test', operation, {
            timeout: 100,
            volumeThreshold: 100, // High threshold to prevent opening
          });
        } catch {
          // Expected
        }
      }

      const stats = service.get('failure-stats-test');
      expect(stats!.stats.failures).toBe(3);
    });

    it('should return all circuit breaker stats', async () => {
      const op1 = jest.fn().mockResolvedValue('result1');
      const op2 = jest.fn().mockResolvedValue('result2');
      const op3 = jest.fn().mockResolvedValue('result3');

      await service.execute('resource-a', op1);
      await service.execute('resource-b', op2);
      await service.execute('resource-c', op3);

      const allStats = service.getAll();
      expect(allStats).toHaveLength(3);
      expect(allStats.map(s => s.name).sort()).toEqual(['resource-a', 'resource-b', 'resource-c']);
    });

    it('should return null for non-existent circuit breaker', () => {
      const stats = service.get('non-existent');
      expect(stats).toBeNull();
    });
  });

  // ───────────────────────────────────────────────────────────────────────────
  // Manual Control
  // ───────────────────────────────────────────────────────────────────────────

  describe('Manual Control', () => {
    it('should manually reset a circuit breaker', async () => {
      const operation = jest.fn().mockRejectedValue(new Error('Error'));

      // Open the circuit
      for (let i = 0; i < 15; i++) {
        try {
          await service.execute('reset-test', operation, {
            timeout: 100,
            resetTimeout: 60000, // Long timeout
            errorThresholdPercentage: 50,
            volumeThreshold: 10,
          });
        } catch {
          // Expected
        }
      }

      expect(service.get('reset-test')!.state).toBe('OPEN');

      // Manually reset
      service.reset('reset-test');

      // Circuit should be closed
      expect(service.get('reset-test')!.state).toBe('CLOSED');
    }, 10000);

    it('should reset all circuit breakers', async () => {
      const operation1 = jest.fn().mockRejectedValue(new Error('Error 1'));
      const operation2 = jest.fn().mockRejectedValue(new Error('Error 2'));

      // Open multiple circuits with different operations
      for (let i = 0; i < 15; i++) {
        try {
          await service.execute('reset-all-1', operation1, {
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
          await service.execute('reset-all-2', operation2, {
            timeout: 100,
            resetTimeout: 60000,
            errorThresholdPercentage: 50,
            volumeThreshold: 10,
          });
        } catch {
          // Expected
        }
      }

      expect(service.get('reset-all-1')!.state).toBe('OPEN');
      expect(service.get('reset-all-2')!.state).toBe('OPEN');

      // Reset all
      service.resetAll();

      // All circuits should be closed
      expect(service.get('reset-all-1')!.state).toBe('CLOSED');
      expect(service.get('reset-all-2')!.state).toBe('CLOSED');
    }, 10000);

    it('should remove a circuit breaker', async () => {
      const operation = jest.fn().mockResolvedValue('success');

      await service.execute('remove-test', operation);
      expect(service.get('remove-test')).not.toBeNull();

      service.remove('remove-test');
      expect(service.get('remove-test')).toBeNull();
    });

    it('should handle reset of non-existent circuit breaker', () => {
      // Should not throw
      expect(() => service.reset('non-existent')).not.toThrow();
    });
  });

  // ───────────────────────────────────────────────────────────────────────────
  // Custom Configuration
  // ───────────────────────────────────────────────────────────────────────────

  describe('Custom Configuration', () => {
    it('should apply custom timeout configuration', async () => {
      const operation = jest.fn().mockImplementation(
        () => new Promise(resolve => setTimeout(() => resolve('success'), 300))
      );

      // Should timeout with 100ms config
      await expect(
        service.execute('custom-timeout-1', operation, {
          timeout: 100,
          volumeThreshold: 1,
        })
      ).rejects.toThrow();

      // Should succeed with 500ms config
      const result = await service.execute('custom-timeout-2', operation, {
        timeout: 500,
      });

      expect(result).toBe('success');
    });

    it('should apply custom error threshold', async () => {
      const operation = jest.fn().mockRejectedValue(new Error('Error'));

      // With 90% threshold, need more failures to open
      for (let i = 0; i < 15; i++) {
        try {
          await service.execute('high-threshold', operation, {
            timeout: 100,
            errorThresholdPercentage: 90, // Very high threshold
            volumeThreshold: 10,
            resetTimeout: 1000,
          });
        } catch {
          // Expected
        }
      }

      // Should be open even with high threshold (100% failures)
      const stats = service.get('high-threshold');
      expect(stats!.state).toBe('OPEN');
    }, 10000);
  });

  // ───────────────────────────────────────────────────────────────────────────
  // Fallback Strategies
  // ───────────────────────────────────────────────────────────────────────────

  describe('Fallback Strategies', () => {
    it('should use fallback function when operation fails', async () => {
      const operation = jest.fn().mockRejectedValue(new Error('Operation failed'));
      const fallback = jest.fn().mockReturnValue('Fallback result');

      const result = await service.execute('fallback-test', operation, {
        timeout: 100,
        fallback,
      });

      expect(result).toBe('Fallback result');
      expect(fallback).toHaveBeenCalledWith(expect.any(Error));
      expect(fallback).toHaveBeenCalledTimes(1);

      const stats = service.get('fallback-test');
      expect(stats!.stats.fallbacks).toBeGreaterThan(0);
    });

    it('should use fallback when circuit is open', async () => {
      const operation = jest.fn().mockRejectedValue(new Error('Service down'));
      const fallback = jest.fn().mockReturnValue({ cached: true, data: 'Cached data' });

      // Open the circuit
      for (let i = 0; i < 15; i++) {
        await service.execute('fallback-open-test', operation, {
          timeout: 100,
          resetTimeout: 60000,
          errorThresholdPercentage: 50,
          volumeThreshold: 10,
          fallback,
        });
      }

      expect(service.get('fallback-open-test')!.state).toBe('OPEN');

      // Next request should use fallback without calling operation
      const callsBefore = operation.mock.calls.length;
      const result = await service.execute('fallback-open-test', operation, {
        timeout: 100,
        fallback,
      });

      expect(result).toEqual({ cached: true, data: 'Cached data' });

      // Fallback should be called when circuit is open
      expect(fallback.mock.calls.length).toBeGreaterThan(0);

      const stats = service.get('fallback-open-test');
      expect(stats!.stats.fallbacks).toBeGreaterThan(0);
    }, 10000);

    it('should not use fallback when operation succeeds', async () => {
      const operation = jest.fn().mockResolvedValue('Success');
      const fallback = jest.fn().mockReturnValue('Fallback');

      const result = await service.execute('no-fallback-test', operation, {
        fallback,
      });

      expect(result).toBe('Success');
      expect(fallback).not.toHaveBeenCalled();

      const stats = service.get('no-fallback-test');
      expect(stats!.stats.fallbacks).toBe(0);
    });

    it('should support async fallback function', async () => {
      const operation = jest.fn().mockRejectedValue(new Error('Failed'));
      const fallback = jest.fn().mockResolvedValue('Async fallback result');

      const result = await service.execute('async-fallback-test', operation, {
        timeout: 100,
        fallback,
      });

      expect(result).toBe('Async fallback result');
      expect(fallback).toHaveBeenCalled();
    });

    it('should pass error to fallback function', async () => {
      const testError = new Error('Specific error message');
      const operation = jest.fn().mockRejectedValue(testError);
      const fallback = jest.fn((error: Error) => ({
        error: error.message,
        fallback: true,
      }));

      const result = await service.execute('fallback-error-test', operation, {
        timeout: 100,
        fallback,
      });

      expect(result).toEqual({
        error: 'Specific error message',
        fallback: true,
      });
      expect(fallback).toHaveBeenCalledWith(testError);
    });
  });
});
