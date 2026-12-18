import { BaseError } from './base.error';

/**
 * Rate Limit Error
 *
 * Error thrown when rate limits are exceeded
 */
export class RateLimitError extends BaseError {
  public readonly limit: number;
  public readonly resetAt?: Date;
  public readonly resource?: string;

  constructor(
    message: string,
    limit: number,
    metadata: Record<string, any> = {},
    resetAt?: Date,
  ) {
    const resource = metadata.resource;

    super(
      message,
      'RATE_LIMIT_EXCEEDED',
      429,
      {
        ...metadata,
        limit,
        resetAt: resetAt?.toISOString(),
      },
      RateLimitError.getUserMessage(limit, resetAt, resource),
      false, // Don't report rate limits to Sentry (expected behavior)
    );

    this.limit = limit;
    this.resetAt = resetAt;
    this.resource = resource;
  }

  /**
   * Get user-friendly message with retry information
   */
  private static getUserMessage(
    limit: number,
    resetAt?: Date,
    resource?: string,
  ): string {
    const resourceName = resource ? ` para ${resource}` : '';
    const baseMessage = `Você excedeu o limite de ${limit} requisições${resourceName}.`;

    if (resetAt) {
      const now = new Date();
      const diffMs = resetAt.getTime() - now.getTime();
      const diffSeconds = Math.ceil(diffMs / 1000);
      const diffMinutes = Math.ceil(diffMs / 1000 / 60);

      if (diffSeconds < 60) {
        return `${baseMessage} Tente novamente em alguns segundos.`;
      } else if (diffMinutes < 60) {
        return `${baseMessage} Tente novamente em ${diffMinutes} minuto${diffMinutes > 1 ? 's' : ''}.`;
      } else {
        const diffHours = Math.ceil(diffMinutes / 60);
        return `${baseMessage} Tente novamente em ${diffHours} hora${diffHours > 1 ? 's' : ''}.`;
      }
    }

    return `${baseMessage} Por favor, aguarde alguns instantes e tente novamente.`;
  }

  /**
   * Get remaining time until rate limit reset in seconds
   */
  getRemainingTimeSeconds(): number | null {
    if (!this.resetAt) return null;

    const now = new Date();
    const diffMs = this.resetAt.getTime() - now.getTime();
    return Math.ceil(diffMs / 1000);
  }
}
