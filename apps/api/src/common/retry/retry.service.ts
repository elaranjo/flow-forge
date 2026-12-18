import { Injectable, Logger } from '@nestjs/common';

/**
 * Retry configuration options.
 */
export interface RetryConfig {
  /**
   * Maximum number of retry attempts.
   * @default 3
   */
  retries?: number;

  /**
   * Exponential backoff factor.
   * @default 2
   */
  factor?: number;

  /**
   * Minimum timeout between retries (ms).
   * @default 1000
   */
  minTimeout?: number;

  /**
   * Maximum timeout between retries (ms).
   * @default 10000
   */
  maxTimeout?: number;

  /**
   * Maximum time for the entire operation including all retries (ms).
   * @default 30000
   */
  operationTimeout?: number;

  /**
   * Custom function to determine if an error should trigger a retry.
   * @default undefined (retry all errors)
   */
  shouldRetry?: (error: Error) => boolean;

  /**
   * Callback invoked on each failed attempt.
   */
  onFailedAttempt?: (context: RetryContext) => void | Promise<void>;
}

/**
 * Retry context passed to onFailedAttempt callback.
 */
export interface RetryContext {
  error: Error;
  attemptNumber: number;
  retriesLeft: number;
  retriesConsumed: number;
}

/**
 * Categorias de erros para estratégias de retry.
 */
export enum ErrorCategory {
  TRANSIENT = 'TRANSIENT',       // Erros temporários (429, 503, timeout)
  PERMANENT = 'PERMANENT',       // Erros permanentes (401, 404, 400)
  NETWORK = 'NETWORK',           // Erros de rede
  TIMEOUT = 'TIMEOUT',           // Timeout
  UNKNOWN = 'UNKNOWN',           // Erro desconhecido
}

/**
 * Custom error to abort retries.
 */
export class AbortError extends Error {
  readonly originalError: Error;

  constructor(error: Error) {
    super(error.message);
    this.name = 'AbortError';
    this.originalError = error;
    this.stack = error.stack;
  }
}

/**
 * Service for executing operations with retry logic and exponential backoff.
 *
 * Features:
 * - Exponential backoff with configurable factor
 * - Maximum retry attempts
 * - Operation timeout
 * - Smart error categorization
 * - Logging and metrics
 *
 * Usage:
 * ```typescript
 * const result = await retryService.execute(
 *   () => llmService.chat(...),
 *   { retries: 3, minTimeout: 1000 }
 * );
 * ```
 */
@Injectable()
export class RetryService {
  private readonly logger = new Logger(RetryService.name);

  /**
   * Default retry configuration.
   */
  private readonly DEFAULT_CONFIG: Required<Omit<RetryConfig, 'shouldRetry' | 'onFailedAttempt'>> = {
    retries: 3,
    factor: 2,
    minTimeout: 1000,
    maxTimeout: 10000,
    operationTimeout: 30000,
  };

  /**
   * Execute an operation with retry logic.
   *
   * @param operation - Function to execute
   * @param config - Retry configuration
   * @returns Result of the operation
   */
  async execute<T>(
    operation: () => Promise<T>,
    config?: RetryConfig,
  ): Promise<T> {
    const finalConfig = { ...this.DEFAULT_CONFIG, ...config };
    const maxAttempts = finalConfig.retries + 1; // Initial attempt + retries
    let lastError: Error;

    for (let attemptNumber = 1; attemptNumber <= maxAttempts; attemptNumber++) {
      try {
        // Apply timeout if configured
        if (finalConfig.operationTimeout) {
          return await this.withTimeout(
            operation(),
            finalConfig.operationTimeout,
          );
        }
        return await operation();
      } catch (error) {
        // Convert non-Error objects to Error
        if (!(error instanceof Error)) {
          lastError = new Error(String(error));
        } else {
          lastError = error;
        }

        // Don't retry if it's an AbortError
        if (error instanceof AbortError) {
          throw error.originalError;
        }

        const retriesLeft = maxAttempts - attemptNumber;
        const retriesConsumed = attemptNumber - 1;

        // Check if we should retry
        const shouldRetry = this.shouldRetryError(
          lastError,
          config?.shouldRetry,
        );

        if (!shouldRetry || retriesLeft === 0) {
          // No more retries or error is not retryable
          this.logger.error(
            `Operation failed after ${attemptNumber} attempt(s): ${lastError.message}`,
            lastError.stack,
          );
          throw lastError;
        }

        // Calculate delay
        const delay = this.calculateDelay(attemptNumber, finalConfig);

        // Create retry context
        const context: RetryContext = {
          error: lastError,
          attemptNumber,
          retriesLeft,
          retriesConsumed,
        };

        // Log failure
        const category = this.categorizeError(lastError);
        this.logger.warn(
          `Attempt ${attemptNumber}/${maxAttempts} failed ` +
          `(${category}): ${lastError.message}. ` +
          `Retrying in ${delay}ms... (${retriesLeft} retries left)`,
        );

        // Call custom callback if provided
        if (config?.onFailedAttempt) {
          await config.onFailedAttempt(context);
        }

        // Wait before retry
        await this.sleep(delay);
      }
    }

    // This should never be reached, but TypeScript requires it
    throw lastError!;
  }

  /**
   * Execute an LLM call with retry logic optimized for LLM providers.
   *
   * Automatically retries on:
   * - Rate limits (429)
   * - Server errors (5xx)
   * - Timeouts
   * - Network errors
   *
   * Does NOT retry on:
   * - Authentication errors (401, 403)
   * - Invalid requests (400, 422)
   * - Not found (404)
   */
  async executeLLMCall<T>(
    operation: () => Promise<T>,
    config?: Omit<RetryConfig, 'shouldRetry'>,
  ): Promise<T> {
    return this.execute(operation, {
      ...config,
      shouldRetry: (error) => this.shouldRetryLLMError(error),
    });
  }

  /**
   * Execute an external API call with retry logic.
   */
  async executeAPICall<T>(
    operation: () => Promise<T>,
    config?: Omit<RetryConfig, 'shouldRetry'>,
  ): Promise<T> {
    return this.execute(operation, {
      retries: 2, // Less retries for external APIs
      minTimeout: 500,
      maxTimeout: 5000,
      ...config,
      shouldRetry: (error) => this.shouldRetryAPIError(error),
    });
  }

  /**
   * Execute a database operation with retry logic.
   */
  async executeDatabaseOperation<T>(
    operation: () => Promise<T>,
    config?: Omit<RetryConfig, 'shouldRetry'>,
  ): Promise<T> {
    return this.execute(operation, {
      retries: 2,
      minTimeout: 100,
      maxTimeout: 1000,
      ...config,
      shouldRetry: (error) => this.shouldRetryDatabaseError(error),
    });
  }

  /**
   * Categorize error for logging and metrics.
   */
  private categorizeError(error: Error): ErrorCategory {
    const message = error.message.toLowerCase();
    const errorName = error.name.toLowerCase();

    // HTTP errors
    if ('status' in error || 'statusCode' in error) {
      const status = (error as any).status || (error as any).statusCode;

      if (status === 429) return ErrorCategory.TRANSIENT; // Rate limit
      if (status >= 500) return ErrorCategory.TRANSIENT; // Server error
      if (status === 408) return ErrorCategory.TIMEOUT; // Request timeout
      if ([401, 403, 404, 400, 422].includes(status)) return ErrorCategory.PERMANENT;
    }

    // Timeout errors
    if (
      message.includes('timeout') ||
      message.includes('timed out') ||
      errorName.includes('timeout')
    ) {
      return ErrorCategory.TIMEOUT;
    }

    // Network errors
    if (
      message.includes('econnrefused') ||
      message.includes('enotfound') ||
      message.includes('network') ||
      message.includes('socket') ||
      errorName.includes('fetch')
    ) {
      return ErrorCategory.NETWORK;
    }

    return ErrorCategory.UNKNOWN;
  }

  /**
   * Determine if an error should be retried.
   */
  private shouldRetryError(
    error: Error,
    customShouldRetry?: (error: Error) => boolean,
  ): boolean {
    // Use custom logic if provided
    if (customShouldRetry) {
      return customShouldRetry(error);
    }

    // Default: retry on transient, timeout, network, and unknown errors
    const category = this.categorizeError(error);
    return category !== ErrorCategory.PERMANENT;
  }

  /**
   * Determine if an LLM error should be retried.
   */
  private shouldRetryLLMError(error: Error): boolean {
    if ('status' in error || 'statusCode' in error) {
      const status = (error as any).status || (error as any).statusCode;

      // Retry on rate limits and server errors
      if (status === 429 || status >= 500) return true;

      // Do not retry on auth/validation errors
      if ([401, 403, 400, 422, 404].includes(status)) return false;
    }

    // Retry on timeouts and network errors
    const category = this.categorizeError(error);
    return [ErrorCategory.TIMEOUT, ErrorCategory.NETWORK, ErrorCategory.UNKNOWN].includes(category);
  }

  /**
   * Determine if an API error should be retried.
   */
  private shouldRetryAPIError(error: Error): boolean {
    if ('status' in error || 'statusCode' in error) {
      const status = (error as any).status || (error as any).statusCode;

      // Retry only on server errors and rate limits
      if (status === 429 || status >= 500) return true;
      return false;
    }

    // Retry on network errors
    const category = this.categorizeError(error);
    return category === ErrorCategory.NETWORK;
  }

  /**
   * Determine if a database error should be retried.
   */
  private shouldRetryDatabaseError(error: Error): boolean {
    const message = error.message.toLowerCase();

    // Retry on deadlocks and connection errors
    if (
      message.includes('deadlock') ||
      message.includes('connection') ||
      message.includes('timeout') ||
      message.includes('too many connections')
    ) {
      return true;
    }

    return false;
  }

  /**
   * Calculate delay for next retry attempt with exponential backoff.
   */
  private calculateDelay(attemptNumber: number, config: RetryConfig): number {
    const { minTimeout = 1000, factor = 2, maxTimeout = 10000 } = config;
    const delay = minTimeout * Math.pow(factor, attemptNumber - 1);
    return Math.min(delay, maxTimeout);
  }

  /**
   * Sleep for a given duration.
   */
  private sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  /**
   * Execute operation with timeout.
   */
  private async withTimeout<T>(
    promise: Promise<T>,
    timeoutMs: number,
  ): Promise<T> {
    let timeoutHandle: NodeJS.Timeout;

    const timeoutPromise = new Promise<never>((_, reject) => {
      timeoutHandle = setTimeout(() => {
        reject(new Error(`Operation timed out after ${timeoutMs}ms`));
      }, timeoutMs);
    });

    try {
      return await Promise.race([promise, timeoutPromise]);
    } finally {
      clearTimeout(timeoutHandle!);
    }
  }

  /**
   * Get retry statistics for monitoring.
   */
  getRetryStats(): {
    defaultConfig: RetryConfig;
  } {
    return {
      defaultConfig: this.DEFAULT_CONFIG,
    };
  }
}
