/**
 * Base Error Class
 *
 * All custom application errors extend this class.
 * Provides consistent error structure with:
 * - Unique error codes for categorization
 * - HTTP status codes for API responses
 * - Metadata for debugging and logging
 * - User-friendly messages separate from technical details
 * - Serialization support for logging/Sentry
 */
export abstract class BaseError extends Error {
  /**
   * Unique error code for categorization (e.g., 'LLM_RATE_LIMIT', 'TOOL_EXECUTION_FAILED')
   */
  public readonly code: string;

  /**
   * HTTP status code for API responses
   */
  public readonly statusCode: number;

  /**
   * Additional context for debugging and logging
   */
  public readonly metadata: Record<string, any>;

  /**
   * User-friendly message (optional, defaults to technical message)
   */
  public readonly userMessage?: string;

  /**
   * Whether this error should be reported to Sentry (critical errors only)
   */
  public readonly reportToSentry: boolean;

  constructor(
    message: string,
    code: string,
    statusCode: number = 500,
    metadata: Record<string, any> = {},
    userMessage?: string,
    reportToSentry: boolean = false,
  ) {
    super(message);
    this.name = this.constructor.name;
    this.code = code;
    this.statusCode = statusCode;
    this.metadata = metadata;
    this.userMessage = userMessage;
    this.reportToSentry = reportToSentry;

    // Maintains proper stack trace for where our error was thrown (only available on V8)
    if (Error.captureStackTrace) {
      Error.captureStackTrace(this, this.constructor);
    }
  }

  /**
   * Serialize error for logging/Sentry
   */
  toJSON(): Record<string, any> {
    return {
      name: this.name,
      code: this.code,
      message: this.message,
      userMessage: this.userMessage,
      statusCode: this.statusCode,
      metadata: this.metadata,
      stack: this.stack,
    };
  }

  /**
   * Get user-friendly message or fallback to technical message
   */
  getUserMessage(): string {
    return this.userMessage || this.message;
  }
}
