import { Injectable, Logger } from '@nestjs/common';
import CircuitBreaker from 'opossum';

export interface CircuitBreakerConfig<T = any> {
  /**
   * Timeout in milliseconds for the operation.
   * If the operation takes longer, it's considered a failure.
   * @default 30000 (30 seconds)
   */
  timeout?: number;

  /**
   * Percentage of errors that triggers the circuit to open.
   * @default 50 (50%)
   */
  errorThresholdPercentage?: number;

  /**
   * Time in milliseconds to wait before attempting to close the circuit again.
   * @default 60000 (1 minute)
   */
  resetTimeout?: number;

  /**
   * Rolling window size for error calculation (in milliseconds).
   * @default 10000 (10 seconds)
   */
  rollingCountTimeout?: number;

  /**
   * Number of requests in rolling window before evaluating threshold.
   * @default 10
   */
  volumeThreshold?: number;

  /**
   * Whether to enable the circuit breaker.
   * @default true
   */
  enabled?: boolean;

  /**
   * Optional fallback function to call when circuit is open or operation fails.
   * Receives the error that caused the failure.
   * @example
   * fallback: (error) => ({ success: false, error: 'Service temporarily unavailable' })
   */
  fallback?: (error: Error) => T | Promise<T>;
}

export interface CircuitBreakerStats {
  name: string;
  state: 'OPEN' | 'HALF_OPEN' | 'CLOSED';
  stats: {
    fires: number;
    failures: number;
    successes: number;
    rejects: number;
    timeouts: number;
    fallbacks: number;
    semaphoreRejections: number;
    percentile99: number;
    percentile95: number;
    percentile50: number;
    mean: number;
  };
}

/**
 * Circuit Breaker Service
 *
 * Implements the Circuit Breaker pattern to prevent cascading failures.
 * When a resource (API, database, LLM provider) is failing repeatedly,
 * the circuit "opens" and fails fast instead of waiting for timeouts.
 *
 * Circuit States:
 * - CLOSED: Normal operation, requests pass through
 * - OPEN: Too many failures, requests fail immediately
 * - HALF_OPEN: Testing if the resource recovered, allows one request through
 *
 * Usage:
 * ```typescript
 * const result = await circuitBreakerService.execute(
 *   'openai-api',
 *   () => llmService.chat(config, messages),
 *   { timeout: 30000, errorThresholdPercentage: 50 }
 * );
 * ```
 */
@Injectable()
export class CircuitBreakerService {
  private readonly logger = new Logger(CircuitBreakerService.name);
  private readonly breakers = new Map<string, CircuitBreaker>();

  private readonly DEFAULT_CONFIG: Omit<Required<CircuitBreakerConfig>, 'fallback'> = {
    timeout: 30000,
    errorThresholdPercentage: 50,
    resetTimeout: 60000,
    rollingCountTimeout: 10000,
    volumeThreshold: 10,
    enabled: true,
  };

  /**
   * Execute an operation with circuit breaker protection.
   *
   * @param name Unique identifier for this circuit breaker (e.g., 'openai-api', 'database-query')
   * @param operation The async operation to execute
   * @param config Circuit breaker configuration
   * @returns The result of the operation
   */
  async execute<T>(
    name: string,
    operation: () => Promise<T>,
    config?: CircuitBreakerConfig,
  ): Promise<T> {
    const finalConfig = { ...this.DEFAULT_CONFIG, ...config };

    // If disabled, execute directly without circuit breaker
    if (!finalConfig.enabled) {
      return operation();
    }

    // Get or create circuit breaker for this resource
    let breaker = this.breakers.get(name);
    if (!breaker) {
      breaker = this.createCircuitBreaker(name, operation, finalConfig);
      this.breakers.set(name, breaker);
    }

    // Execute with circuit breaker
    return breaker.fire() as Promise<T>;
  }

  /**
   * Create a new circuit breaker instance with event listeners and optional fallback.
   */
  private createCircuitBreaker<T>(
    name: string,
    operation: () => Promise<T>,
    config: Omit<Required<CircuitBreakerConfig<T>>, 'fallback'> & CircuitBreakerConfig<T>,
  ): CircuitBreaker {
    const breaker = new CircuitBreaker(operation, {
      timeout: config.timeout,
      errorThresholdPercentage: config.errorThresholdPercentage,
      resetTimeout: config.resetTimeout,
      rollingCountTimeout: config.rollingCountTimeout,
      volumeThreshold: config.volumeThreshold,
    });

    // Configure fallback function if provided
    if (config.fallback) {
      breaker.fallback(config.fallback);
      this.logger.log(`Circuit breaker "${name}" configured with fallback strategy`);

      // Note: opossum v8 doesn't expose 'fallback' event in TypeScript types,
      // but fallback logging is still available through stats.fallbacks
    }

    // Log when circuit opens (too many failures)
    breaker.on('open', () => {
      this.logger.error(
        `Circuit breaker OPEN for "${name}". ` +
        `Too many failures (>${config.errorThresholdPercentage}%). ` +
        `Will retry after ${config.resetTimeout}ms.`
      );
    });

    // Log when circuit closes (recovered)
    breaker.on('close', () => {
      this.logger.log(
        `Circuit breaker CLOSED for "${name}". ` +
        `Resource has recovered.`
      );
    });

    // Log when entering half-open state (testing recovery)
    breaker.on('halfOpen', () => {
      this.logger.warn(
        `Circuit breaker HALF_OPEN for "${name}". ` +
        `Testing if resource has recovered...`
      );
    });

    // Log individual failures
    breaker.on('failure', (error: Error) => {
      this.logger.warn(
        `Circuit breaker failure for "${name}": ${error.message}`
      );
    });

    // Log when circuit rejects request (fast fail)
    breaker.on('reject', () => {
      this.logger.warn(
        `Circuit breaker REJECTED request for "${name}". ` +
        `Circuit is OPEN, failing fast.`
      );
    });

    // Log timeouts
    breaker.on('timeout', () => {
      this.logger.warn(
        `Circuit breaker TIMEOUT for "${name}" (>${config.timeout}ms)`
      );
    });

    return breaker;
  }

  /**
   * Get status of all circuit breakers.
   */
  getAll(): CircuitBreakerStats[] {
    const stats: CircuitBreakerStats[] = [];

    for (const [name, breaker] of this.breakers.entries()) {
      const breakerStats = breaker.stats;
      stats.push({
        name,
        state: this.getState(breaker),
        stats: {
          fires: breakerStats.fires,
          failures: breakerStats.failures,
          successes: breakerStats.successes,
          rejects: breakerStats.rejects,
          timeouts: breakerStats.timeouts,
          fallbacks: breakerStats.fallbacks,
          semaphoreRejections: breakerStats.semaphoreRejections,
          percentile99: breakerStats.percentiles['0.99'] || 0,
          percentile95: breakerStats.percentiles['0.95'] || 0,
          percentile50: breakerStats.percentiles['0.5'] || 0,
          mean: breakerStats.latencyMean || 0,
        },
      });
    }

    return stats;
  }

  /**
   * Get status of a specific circuit breaker.
   */
  get(name: string): CircuitBreakerStats | null {
    const breaker = this.breakers.get(name);
    if (!breaker) {
      return null;
    }

    const breakerStats = breaker.stats;
    return {
      name,
      state: this.getState(breaker),
      stats: {
        fires: breakerStats.fires,
        failures: breakerStats.failures,
        successes: breakerStats.successes,
        rejects: breakerStats.rejects,
        timeouts: breakerStats.timeouts,
        fallbacks: breakerStats.fallbacks,
        semaphoreRejections: breakerStats.semaphoreRejections,
        percentile99: breakerStats.percentiles['0.99'] || 0,
        percentile95: breakerStats.percentiles['0.95'] || 0,
        percentile50: breakerStats.percentiles['0.5'] || 0,
        mean: breakerStats.latencyMean || 0,
      },
    };
  }

  /**
   * Manually reset a circuit breaker to CLOSED state.
   * Useful for admin actions or after fixing the underlying issue.
   */
  reset(name: string): void {
    const breaker = this.breakers.get(name);
    if (!breaker) {
      this.logger.warn(`Cannot reset circuit breaker "${name}": not found`);
      return;
    }

    breaker.close();
    this.logger.log(`Circuit breaker "${name}" manually reset to CLOSED state`);
  }

  /**
   * Reset all circuit breakers.
   */
  resetAll(): void {
    for (const [name, breaker] of this.breakers.entries()) {
      breaker.close();
      this.logger.log(`Circuit breaker "${name}" reset to CLOSED state`);
    }
  }

  /**
   * Remove a circuit breaker.
   */
  remove(name: string): void {
    const breaker = this.breakers.get(name);
    if (breaker) {
      breaker.shutdown();
      this.breakers.delete(name);
      this.logger.log(`Circuit breaker "${name}" removed`);
    }
  }

  /**
   * Get the current state of a circuit breaker.
   */
  private getState(breaker: CircuitBreaker): 'OPEN' | 'HALF_OPEN' | 'CLOSED' {
    if (breaker.opened) return 'OPEN';
    if (breaker.halfOpen) return 'HALF_OPEN';
    return 'CLOSED';
  }
}
