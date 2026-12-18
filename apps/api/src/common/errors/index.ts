/**
 * Custom Error Classes
 *
 * Centralized error handling with:
 * - Consistent error structure
 * - User-friendly messages
 * - Error categorization and codes
 * - Sentry reporting control
 * - HTTP status code mapping
 */

export * from './base.error';
export * from './llm.error';
export * from './tool-execution.error';
export * from './agent-configuration.error';
export * from './rate-limit.error';
export * from './prompt-injection.error';
export * from './error-mapper';
