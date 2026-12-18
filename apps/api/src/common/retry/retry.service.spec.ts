import { Test, TestingModule } from '@nestjs/testing';
import { RetryService, ErrorCategory } from './retry.service';

describe('RetryService', () => {
  let service: RetryService;
  let attemptCount: number;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [RetryService],
    }).compile();

    service = module.get<RetryService>(RetryService);
    attemptCount = 0;
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });

  // ───────────────────────────────────────────────────────────────────────────
  // Basic Retry Logic
  // ───────────────────────────────────────────────────────────────────────────

  describe('Basic Retry Logic', () => {
    it('should succeed on first attempt', async () => {
      const operation = jest.fn().mockResolvedValue('success');

      const result = await service.execute(operation, { retries: 3 });

      expect(result).toBe('success');
      expect(operation).toHaveBeenCalledTimes(1);
    });

    it('should retry on failure and succeed', async () => {
      const operation = jest.fn()
        .mockRejectedValueOnce(new Error('Temporary failure'))
        .mockRejectedValueOnce(new Error('Temporary failure'))
        .mockResolvedValueOnce('success');

      const result = await service.execute(operation, {
        retries: 3,
        minTimeout: 10,
        maxTimeout: 100,
      });

      expect(result).toBe('success');
      expect(operation).toHaveBeenCalledTimes(3);
    });

    it('should fail after max retries', async () => {
      const operation = jest.fn().mockRejectedValue(new Error('Persistent failure'));

      await expect(
        service.execute(operation, { retries: 2, minTimeout: 10 })
      ).rejects.toThrow('Persistent failure');

      expect(operation).toHaveBeenCalledTimes(3); // 1 initial + 2 retries
    });

    it('should respect custom retry count', async () => {
      const operation = jest.fn().mockRejectedValue(new Error('Failure'));

      await expect(
        service.execute(operation, { retries: 5, minTimeout: 10 })
      ).rejects.toThrow();

      expect(operation).toHaveBeenCalledTimes(6); // 1 initial + 5 retries
    });
  });

  // ───────────────────────────────────────────────────────────────────────────
  // Exponential Backoff
  // ───────────────────────────────────────────────────────────────────────────

  describe('Exponential Backoff', () => {
    it('should apply exponential backoff between retries', async () => {
      const timestamps: number[] = [];
      const operation = jest.fn().mockImplementation(async () => {
        timestamps.push(Date.now());
        throw new Error('Failure');
      });

      await expect(
        service.execute(operation, {
          retries: 3,
          minTimeout: 100,
          factor: 2,
          maxTimeout: 10000,
        })
      ).rejects.toThrow();

      expect(timestamps.length).toBe(4); // 1 initial + 3 retries

      // Check delays (approximately): 0ms, 100ms, 200ms, 400ms
      // Allow 50ms tolerance for execution time
      const delay1 = timestamps[1] - timestamps[0];
      const delay2 = timestamps[2] - timestamps[1];
      const delay3 = timestamps[3] - timestamps[2];

      expect(delay1).toBeGreaterThanOrEqual(80); // ~100ms
      expect(delay2).toBeGreaterThanOrEqual(180); // ~200ms
      expect(delay3).toBeGreaterThanOrEqual(350); // ~400ms
    });

    it('should respect maxTimeout', async () => {
      const timestamps: number[] = [];
      const operation = jest.fn().mockImplementation(async () => {
        timestamps.push(Date.now());
        throw new Error('Failure');
      });

      await expect(
        service.execute(operation, {
          retries: 5,
          minTimeout: 100,
          factor: 3,
          maxTimeout: 500, // Cap at 500ms
        })
      ).rejects.toThrow();

      // Delays: 100, 300, 900 (capped to 500), 2700 (capped to 500), 8100 (capped to 500)
      const delay3 = timestamps[3] - timestamps[2];
      const delay4 = timestamps[4] - timestamps[3];

      expect(delay3).toBeLessThan(600); // Should be capped at 500ms
      expect(delay4).toBeLessThan(600); // Should be capped at 500ms
    });
  });

  // ───────────────────────────────────────────────────────────────────────────
  // Error Categorization
  // ───────────────────────────────────────────────────────────────────────────

  describe('Error Categorization', () => {
    it('should not retry on permanent errors (AbortError)', async () => {
      const operation = jest.fn().mockRejectedValue(
        Object.assign(new Error('Unauthorized'), { status: 401 })
      );

      await expect(
        service.executeLLMCall(operation, { retries: 3, minTimeout: 10 })
      ).rejects.toThrow('Unauthorized');

      expect(operation).toHaveBeenCalledTimes(1); // No retries
    });

    it('should retry on transient errors (429)', async () => {
      const operation = jest.fn()
        .mockRejectedValueOnce(Object.assign(new Error('Rate limited'), { status: 429 }))
        .mockResolvedValueOnce('success');

      const result = await service.executeLLMCall(operation, {
        retries: 2,
        minTimeout: 10,
      });

      expect(result).toBe('success');
      expect(operation).toHaveBeenCalledTimes(2);
    });

    it('should retry on server errors (503)', async () => {
      const operation = jest.fn()
        .mockRejectedValueOnce(Object.assign(new Error('Service unavailable'), { status: 503 }))
        .mockResolvedValueOnce('success');

      const result = await service.executeLLMCall(operation, {
        retries: 2,
        minTimeout: 10,
      });

      expect(result).toBe('success');
      expect(operation).toHaveBeenCalledTimes(2);
    });

    it('should retry on timeout errors', async () => {
      const operation = jest.fn()
        .mockRejectedValueOnce(new Error('Request timeout'))
        .mockResolvedValueOnce('success');

      const result = await service.executeLLMCall(operation, {
        retries: 2,
        minTimeout: 10,
      });

      expect(result).toBe('success');
      expect(operation).toHaveBeenCalledTimes(2);
    });

    it('should retry on network errors', async () => {
      const operation = jest.fn()
        .mockRejectedValueOnce(new Error('ECONNREFUSED'))
        .mockResolvedValueOnce('success');

      const result = await service.executeLLMCall(operation, {
        retries: 2,
        minTimeout: 10,
      });

      expect(result).toBe('success');
      expect(operation).toHaveBeenCalledTimes(2);
    });
  });

  // ───────────────────────────────────────────────────────────────────────────
  // LLM-Specific Retry
  // ───────────────────────────────────────────────────────────────────────────

  describe('LLM-Specific Retry', () => {
    it('should retry on LLM rate limits', async () => {
      const operation = jest.fn()
        .mockRejectedValueOnce(Object.assign(new Error('Rate limit'), { status: 429 }))
        .mockResolvedValueOnce({ content: 'AI response' });

      const result = await service.executeLLMCall(operation);

      expect(result).toEqual({ content: 'AI response' });
      expect(operation).toHaveBeenCalledTimes(2);
    });

    it('should not retry on invalid API key (401)', async () => {
      const operation = jest.fn().mockRejectedValue(
        Object.assign(new Error('Invalid API key'), { status: 401 })
      );

      await expect(service.executeLLMCall(operation)).rejects.toThrow('Invalid API key');
      expect(operation).toHaveBeenCalledTimes(1);
    });

    it('should not retry on invalid request (400)', async () => {
      const operation = jest.fn().mockRejectedValue(
        Object.assign(new Error('Invalid prompt'), { status: 400 })
      );

      await expect(service.executeLLMCall(operation)).rejects.toThrow('Invalid prompt');
      expect(operation).toHaveBeenCalledTimes(1);
    });

    it('should use default LLM retry config', async () => {
      const operation = jest.fn()
        .mockRejectedValueOnce(Object.assign(new Error('Temporary'), { status: 503 }))
        .mockRejectedValueOnce(Object.assign(new Error('Temporary'), { status: 503 }))
        .mockResolvedValueOnce('success');

      const result = await service.executeLLMCall(operation);

      expect(result).toBe('success');
      expect(operation).toHaveBeenCalledTimes(3);
    });
  });

  // ───────────────────────────────────────────────────────────────────────────
  // API-Specific Retry
  // ───────────────────────────────────────────────────────────────────────────

  describe('API-Specific Retry', () => {
    it('should retry API calls with reduced retries', async () => {
      const operation = jest.fn()
        .mockRejectedValueOnce(Object.assign(new Error('Server error'), { status: 500 }))
        .mockResolvedValueOnce({ data: 'API response' });

      const result = await service.executeAPICall(operation);

      expect(result).toEqual({ data: 'API response' });
      expect(operation).toHaveBeenCalledTimes(2);
    });

    it('should not retry API auth errors', async () => {
      const operation = jest.fn().mockRejectedValue(
        Object.assign(new Error('Unauthorized'), { status: 401 })
      );

      await expect(service.executeAPICall(operation)).rejects.toThrow('Unauthorized');
      expect(operation).toHaveBeenCalledTimes(1);
    });
  });

  // ───────────────────────────────────────────────────────────────────────────
  // Database-Specific Retry
  // ───────────────────────────────────────────────────────────────────────────

  describe('Database-Specific Retry', () => {
    it('should retry on database deadlocks', async () => {
      const operation = jest.fn()
        .mockRejectedValueOnce(new Error('Deadlock detected'))
        .mockResolvedValueOnce({ rows: [] });

      const result = await service.executeDatabaseOperation(operation);

      expect(result).toEqual({ rows: [] });
      expect(operation).toHaveBeenCalledTimes(2);
    });

    it('should retry on connection errors', async () => {
      const operation = jest.fn()
        .mockRejectedValueOnce(new Error('Connection lost'))
        .mockResolvedValueOnce({ rows: [] });

      const result = await service.executeDatabaseOperation(operation);

      expect(result).toEqual({ rows: [] });
      expect(operation).toHaveBeenCalledTimes(2);
    });

    it('should not retry on syntax errors', async () => {
      const operation = jest.fn().mockRejectedValue(new Error('SQL syntax error'));

      await expect(service.executeDatabaseOperation(operation)).rejects.toThrow('SQL syntax error');
      // Database operation does not retry on unknown errors by default (only specific DB errors)
      expect(operation).toHaveBeenCalledTimes(1);
    });
  });

  // ───────────────────────────────────────────────────────────────────────────
  // Custom Retry Logic
  // ───────────────────────────────────────────────────────────────────────────

  describe('Custom Retry Logic', () => {
    it('should use custom shouldRetry function', async () => {
      const operation = jest.fn()
        .mockRejectedValueOnce(new Error('Custom error'))
        .mockResolvedValueOnce('success');

      const result = await service.execute(operation, {
        retries: 2,
        minTimeout: 10,
        shouldRetry: (error) => error.message.includes('Custom'),
      });

      expect(result).toBe('success');
      expect(operation).toHaveBeenCalledTimes(2);
    });

    it('should not retry if custom shouldRetry returns false', async () => {
      const operation = jest.fn().mockRejectedValue(new Error('Do not retry'));

      await expect(
        service.execute(operation, {
          retries: 3,
          shouldRetry: (error) => !error.message.includes('Do not retry'),
        })
      ).rejects.toThrow('Do not retry');

      expect(operation).toHaveBeenCalledTimes(1);
    });

    it('should call onFailedAttempt callback', async () => {
      const onFailedAttempt = jest.fn();
      const operation = jest.fn()
        .mockRejectedValueOnce(new Error('Fail 1'))
        .mockRejectedValueOnce(new Error('Fail 2'))
        .mockResolvedValueOnce('success');

      await service.execute(operation, {
        retries: 3,
        minTimeout: 10,
        onFailedAttempt,
      });

      expect(onFailedAttempt).toHaveBeenCalledTimes(2);
      expect(onFailedAttempt.mock.calls[0][0].attemptNumber).toBe(1);
      expect(onFailedAttempt.mock.calls[1][0].attemptNumber).toBe(2);
    });
  });

  // ───────────────────────────────────────────────────────────────────────────
  // Operation Timeout
  // ───────────────────────────────────────────────────────────────────────────

  describe('Operation Timeout', () => {
    it('should timeout slow operations', async () => {
      const operation = jest.fn().mockImplementation(
        () => new Promise((resolve) => setTimeout(resolve, 5000))
      );

      await expect(
        service.execute(operation, {
          operationTimeout: 100,
          retries: 0,
        })
      ).rejects.toThrow('Operation timed out after 100ms');
    });

    it('should not timeout fast operations', async () => {
      const operation = jest.fn().mockImplementation(
        async () => {
          await new Promise((resolve) => setTimeout(resolve, 50));
          return 'success';
        }
      );

      const result = await service.execute(operation, {
        operationTimeout: 200,
        retries: 0,
      });

      expect(result).toBe('success');
    });
  });

  // ───────────────────────────────────────────────────────────────────────────
  // Statistics
  // ───────────────────────────────────────────────────────────────────────────

  describe('Statistics', () => {
    it('should return retry stats', () => {
      const stats = service.getRetryStats();

      expect(stats.defaultConfig).toEqual({
        retries: 3,
        factor: 2,
        minTimeout: 1000,
        maxTimeout: 10000,
        operationTimeout: 30000,
      });
    });
  });

  // ───────────────────────────────────────────────────────────────────────────
  // Edge Cases
  // ───────────────────────────────────────────────────────────────────────────

  describe('Edge Cases', () => {
    it('should handle operations that throw non-Error objects', async () => {
      const operation = jest.fn().mockRejectedValue('String error');

      await expect(
        service.execute(operation, { retries: 1, minTimeout: 10 })
      ).rejects.toThrow('String error');
    });

    it('should handle zero retries', async () => {
      const operation = jest.fn().mockRejectedValue(new Error('Failure'));

      await expect(
        service.execute(operation, { retries: 0 })
      ).rejects.toThrow('Failure');

      expect(operation).toHaveBeenCalledTimes(1);
    });

    it('should handle custom config overriding defaults', async () => {
      const operation = jest.fn().mockResolvedValue('success');

      await service.execute(operation, {
        retries: 10,
        factor: 3,
        minTimeout: 50,
        maxTimeout: 5000,
      });

      expect(operation).toHaveBeenCalledTimes(1);
    });
  });
});
