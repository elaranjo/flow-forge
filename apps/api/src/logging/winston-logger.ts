import winston from 'winston';
import DailyRotateFile from 'winston-daily-rotate-file';
import { getTraceId, getSpanId } from '../tracing/tracing-helpers';

/**
 * Winston Logger Configuration
 *
 * Provides structured logging with:
 * - JSON format for production
 * - Pretty-print for development
 * - Trace ID correlation
 * - Multiple transports (console, file, rotation)
 * - Log levels per environment
 * - Error stack traces
 */

// Log levels definition
const levels = {
  error: 0,
  warn: 1,
  info: 2,
  http: 3,
  debug: 4,
};

// Colors for console output
const colors = {
  error: 'red',
  warn: 'yellow',
  info: 'green',
  http: 'magenta',
  debug: 'blue',
};

winston.addColors(colors);

/**
 * Determine log level based on environment
 */
function getLogLevel(): string {
  const env: string = process.env.NODE_ENV || 'development';

  switch (env) {
    case 'production':
      return 'info';
    case 'staging':
      return 'debug';
    case 'test':
      return 'error';
    case 'development':
    default:
      return 'debug';
  }
}

/**
 * Format for adding trace context to logs
 */
const traceFormat = winston.format((info) => {
  const traceId = getTraceId();
  const spanId = getSpanId();

  if (traceId) {
    info.traceId = traceId;
  }

  if (spanId) {
    info.spanId = spanId;
  }

  return info;
});

/**
 * Format for development (pretty-print with colors)
 */
const developmentFormat = winston.format.combine(
  winston.format.timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }),
  traceFormat(),
  winston.format.errors({ stack: true }),
  winston.format.colorize({ all: true }),
  winston.format.printf((info) => {
    const { timestamp, level, message, traceId, spanId, ...meta } = info;

    let log = `${timestamp} [${level}]: ${message}`;

    // Add trace context if available
    if (traceId && typeof traceId === 'string') {
      log += ` | traceId=${traceId.substring(0, 16)}...`;
    }

    if (spanId && typeof spanId === 'string') {
      log += ` | spanId=${spanId.substring(0, 8)}...`;
    }

    // Add metadata if present
    const metaKeys = Object.keys(meta);
    if (metaKeys.length > 0) {
      // Filter out internal winston fields
      const filteredMeta = Object.fromEntries(
        metaKeys
          .filter((key) => !['level', 'splat', 'Symbol(level)', 'Symbol(splat)'].includes(key))
          .map((key) => [key, meta[key]]),
      );

      if (Object.keys(filteredMeta).length > 0) {
        log += ` | ${JSON.stringify(filteredMeta)}`;
      }
    }

    return log;
  }),
);

/**
 * Format for production (JSON structured logging)
 */
const productionFormat = winston.format.combine(
  winston.format.timestamp(),
  traceFormat(),
  winston.format.errors({ stack: true }),
  winston.format.json(),
);

/**
 * Console transport
 */
const consoleTransport = new winston.transports.Console({
  format:
    process.env.NODE_ENV === 'production'
      ? productionFormat
      : developmentFormat,
});

/**
 * File transport for errors only
 */
const errorFileTransport = new DailyRotateFile({
  filename: 'logs/error-%DATE%.log',
  datePattern: 'YYYY-MM-DD',
  level: 'error',
  format: productionFormat,
  maxSize: '20m',
  maxFiles: '14d',
  zippedArchive: true,
});

/**
 * File transport for all logs
 */
const combinedFileTransport = new DailyRotateFile({
  filename: 'logs/combined-%DATE%.log',
  datePattern: 'YYYY-MM-DD',
  format: productionFormat,
  maxSize: '20m',
  maxFiles: '7d',
  zippedArchive: true,
});

/**
 * File transport for HTTP requests
 */
const httpFileTransport = new DailyRotateFile({
  filename: 'logs/http-%DATE%.log',
  datePattern: 'YYYY-MM-DD',
  level: 'http',
  format: productionFormat,
  maxSize: '20m',
  maxFiles: '3d',
  zippedArchive: true,
});

/**
 * Create Winston logger instance
 */
const logger = winston.createLogger({
  levels,
  level: getLogLevel(),
  transports: [consoleTransport],
  // Don't exit on error
  exitOnError: false,
});

// Add file transports in non-test environments
if (process.env.NODE_ENV !== 'test') {
  logger.add(errorFileTransport);
  logger.add(combinedFileTransport);
  logger.add(httpFileTransport);
}

/**
 * Utility function to log with context
 */
export function logWithContext(
  level: 'error' | 'warn' | 'info' | 'http' | 'debug',
  message: string,
  context?: Record<string, any>,
): void {
  logger.log(level, message, context);
}

/**
 * Utility function to log errors with full context
 */
export function logError(
  message: string,
  error: Error | unknown,
  context?: Record<string, any>,
): void {
  if (error instanceof Error) {
    logger.error(message, {
      error: {
        name: error.name,
        message: error.message,
        stack: error.stack,
      },
      ...context,
    });
  } else {
    logger.error(message, {
      error: String(error),
      ...context,
    });
  }
}

/**
 * Utility function to log HTTP requests
 */
export function logHttpRequest(
  method: string,
  url: string,
  statusCode: number,
  duration: number,
  context?: Record<string, any>,
): void {
  logger.http('HTTP Request', {
    method,
    url,
    statusCode,
    duration,
    ...context,
  });
}

/**
 * Create a child logger with additional context
 */
export function createChildLogger(defaultMeta: Record<string, any>): winston.Logger {
  return logger.child(defaultMeta);
}

/**
 * Export the winston logger instance for advanced usage
 */
export { logger };

/**
 * Export a NestJS-compatible logger
 */
export class WinstonLogger {
  log(message: string, context?: string): void {
    logger.info(message, { context });
  }

  error(message: string, trace?: string, context?: string): void {
    logger.error(message, { trace, context });
  }

  warn(message: string, context?: string): void {
    logger.warn(message, { context });
  }

  debug(message: string, context?: string): void {
    logger.debug(message, { context });
  }

  verbose(message: string, context?: string): void {
    logger.debug(message, { context });
  }
}
