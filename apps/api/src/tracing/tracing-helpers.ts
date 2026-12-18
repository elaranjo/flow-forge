import { trace, context, SpanStatusCode, Span, SpanKind, propagation, Context } from '@opentelemetry/api';

/**
 * OpenTelemetry Tracing Helpers
 *
 * Provides convenient utilities for creating custom spans in the application.
 * These helpers ensure consistent span naming, attribute setting, and error handling.
 */

const TRACER_NAME = 'flowforge-api';

/**
 * Get the OpenTelemetry tracer instance.
 * Returns a no-op tracer if tracing is disabled.
 */
export function getTracer() {
  return trace.getTracer(TRACER_NAME);
}

/**
 * Execute a function within a new span.
 * Automatically handles span lifecycle, error recording, and status.
 *
 * @example
 * ```typescript
 * const result = await withSpan('agent.handleMessage', async (span) => {
 *   span.setAttribute('agent.id', agentId);
 *   span.setAttribute('conversation.id', conversationId);
 *   return await processMessage();
 * }, { attributes: { 'tenant.id': tenantId } });
 * ```
 */
export async function withSpan<T>(
  spanName: string,
  fn: (span: Span) => Promise<T>,
  options?: {
    attributes?: Record<string, string | number | boolean>;
    kind?: 'internal' | 'server' | 'client';
  },
): Promise<T> {
  const tracer = getTracer();
  const span = tracer.startSpan(spanName, {
    kind: options?.kind ? getSpanKind(options.kind) : undefined,
  });

  // Set initial attributes
  if (options?.attributes) {
    for (const [key, value] of Object.entries(options.attributes)) {
      span.setAttribute(key, value);
    }
  }

  try {
    // Execute function within span context
    const result = await context.with(trace.setSpan(context.active(), span), () => fn(span));

    // Mark span as successful
    span.setStatus({ code: SpanStatusCode.OK });
    return result;
  } catch (error) {
    // Record exception and mark span as errored
    if (error instanceof Error) {
      span.recordException(error);
      span.setStatus({
        code: SpanStatusCode.ERROR,
        message: error.message,
      });
    } else {
      span.setStatus({
        code: SpanStatusCode.ERROR,
        message: String(error),
      });
    }

    throw error;
  } finally {
    // Always end the span
    span.end();
  }
}

/**
 * Execute a synchronous function within a new span.
 * Useful for wrapping non-async operations.
 */
export function withSpanSync<T>(
  spanName: string,
  fn: (span: Span) => T,
  options?: {
    attributes?: Record<string, string | number | boolean>;
    kind?: 'internal' | 'server' | 'client';
  },
): T {
  const tracer = getTracer();
  const span = tracer.startSpan(spanName, {
    kind: options?.kind ? getSpanKind(options.kind) : undefined,
  });

  // Set initial attributes
  if (options?.attributes) {
    for (const [key, value] of Object.entries(options.attributes)) {
      span.setAttribute(key, value);
    }
  }

  try {
    const result = context.with(trace.setSpan(context.active(), span), () => fn(span));
    span.setStatus({ code: SpanStatusCode.OK });
    return result;
  } catch (error) {
    if (error instanceof Error) {
      span.recordException(error);
      span.setStatus({
        code: SpanStatusCode.ERROR,
        message: error.message,
      });
    } else {
      span.setStatus({
        code: SpanStatusCode.ERROR,
        message: String(error),
      });
    }

    throw error;
  } finally {
    span.end();
  }
}

/**
 * Get the current active span from the context.
 * Returns undefined if no span is active or tracing is disabled.
 */
export function getCurrentSpan(): Span | undefined {
  return trace.getSpan(context.active());
}

/**
 * Add attributes to the current active span.
 * Safe to call even if no span is active (no-op).
 */
export function addSpanAttributes(attributes: Record<string, string | number | boolean>): void {
  const span = getCurrentSpan();
  if (span) {
    for (const [key, value] of Object.entries(attributes)) {
      span.setAttribute(key, value);
    }
  }
}

/**
 * Add a single attribute to the current active span.
 */
export function addSpanAttribute(key: string, value: string | number | boolean): void {
  const span = getCurrentSpan();
  if (span) {
    span.setAttribute(key, value);
  }
}

/**
 * Record an event on the current active span.
 * Events are timestamped annotations with optional attributes.
 */
export function addSpanEvent(
  name: string,
  attributes?: Record<string, string | number | boolean>,
): void {
  const span = getCurrentSpan();
  if (span) {
    span.addEvent(name, attributes);
  }
}

/**
 * Record an exception on the current active span.
 */
export function recordSpanException(error: Error): void {
  const span = getCurrentSpan();
  if (span) {
    span.recordException(error);
  }
}

/**
 * Set the status of the current active span.
 */
export function setSpanStatus(
  status: 'ok' | 'error',
  message?: string,
): void {
  const span = getCurrentSpan();
  if (span) {
    span.setStatus({
      code: status === 'ok' ? SpanStatusCode.OK : SpanStatusCode.ERROR,
      message,
    });
  }
}

/**
 * Helper to map string kind to OpenTelemetry SpanKind enum.
 */
function getSpanKind(kind: 'internal' | 'server' | 'client'): SpanKind {
  switch (kind) {
    case 'server':
      return SpanKind.SERVER;
    case 'client':
      return SpanKind.CLIENT;
    case 'internal':
    default:
      return SpanKind.INTERNAL;
  }
}

/**
 * Standard attribute keys following OpenTelemetry semantic conventions.
 * Use these for consistency across the application.
 */
export const SpanAttributes = {
  // Agent attributes
  AGENT_ID: 'agent.id',
  AGENT_NAME: 'agent.name',
  AGENT_MODEL: 'agent.model',
  AGENT_PROVIDER: 'agent.provider',

  // Conversation attributes
  CONVERSATION_ID: 'conversation.id',
  MESSAGE_ID: 'message.id',
  MESSAGE_LENGTH: 'message.length',

  // Tenant attributes
  TENANT_ID: 'tenant.id',

  // LLM attributes
  LLM_PROVIDER: 'llm.provider',
  LLM_MODEL: 'llm.model',
  LLM_TEMPERATURE: 'llm.temperature',
  LLM_MAX_TOKENS: 'llm.max_tokens',
  LLM_TOKENS_INPUT: 'llm.tokens.input',
  LLM_TOKENS_OUTPUT: 'llm.tokens.output',
  LLM_TOKENS_TOTAL: 'llm.tokens.total',
  LLM_FINISH_REASON: 'llm.finish_reason',

  // Tool attributes
  TOOL_NAME: 'tool.name',
  TOOL_ARGUMENTS: 'tool.arguments',
  TOOL_RESULT: 'tool.result',
  TOOL_SUCCESS: 'tool.success',
  TOOL_ERROR: 'tool.error',
  TOOL_ITERATION: 'tool.iteration',

  // Execution attributes
  EXECUTION_STATUS: 'execution.status',
  EXECUTION_DURATION_MS: 'execution.duration_ms',
  EXECUTION_TOOL_CALLS: 'execution.tool_calls',
  EXECUTION_WARNINGS: 'execution.warnings',
  EXECUTION_PARTIAL_SUCCESS: 'execution.partial_success',

  // RAG attributes
  RAG_ENABLED: 'rag.enabled',
  RAG_CHUNKS: 'rag.chunks',
  RAG_TOKENS: 'rag.tokens',

  // Error attributes
  ERROR_TYPE: 'error.type',
  ERROR_MESSAGE: 'error.message',
  ERROR_STACK: 'error.stack',
} as const;

/**
 * Standard span names for consistency.
 */
export const SpanNames = {
  // Agent orchestration
  AGENT_HANDLE_MESSAGE: 'agent.handleMessage',
  AGENT_ROUTE: 'agent.route',
  AGENT_BUILD_CONTEXT: 'agent.buildContext',
  AGENT_LLM_LOOP: 'agent.llmLoop',
  AGENT_RECORD_EXECUTION: 'agent.recordExecution',

  // LLM operations
  LLM_CHAT: 'llm.chat',
  LLM_RESOLVE_CONFIG: 'llm.resolveConfig',

  // Tool execution
  TOOL_EXECUTE: 'tool.execute',
  TOOL_VALIDATE: 'tool.validate',

  // Knowledge/RAG
  RAG_RETRIEVE: 'rag.retrieve',
  RAG_BUILD_CONTEXT: 'rag.buildContext',

  // Database
  DB_QUERY: 'db.query',
  DB_TRANSACTION: 'db.transaction',
} as const;

/**
 * Inject trace context into HTTP headers for outgoing requests.
 * Use this when making manual HTTP calls that aren't automatically instrumented.
 *
 * @example
 * ```typescript
 * const headers = {};
 * injectTraceContext(headers);
 *
 * await fetch('https://api.example.com', {
 *   headers: {
 *     ...headers,
 *     'Content-Type': 'application/json',
 *   },
 * });
 * ```
 */
export function injectTraceContext(headers: Record<string, string>): void {
  propagation.inject(context.active(), headers);
}

/**
 * Extract trace context from incoming HTTP headers.
 * Use this when receiving HTTP requests that aren't automatically instrumented.
 *
 * Returns a new context with the extracted trace information.
 *
 * @example
 * ```typescript
 * const ctx = extractTraceContext(request.headers);
 * context.with(ctx, () => {
 *   // Your code here will be in the extracted trace context
 *   processRequest();
 * });
 * ```
 */
export function extractTraceContext(headers: Record<string, string | string[]>): Context {
  return propagation.extract(context.active(), headers);
}

/**
 * Get the current trace ID from the active span.
 * Returns undefined if no span is active or tracing is disabled.
 *
 * Useful for logging correlation or debugging.
 *
 * @example
 * ```typescript
 * const traceId = getTraceId();
 * logger.log('Processing request', { traceId });
 * ```
 */
export function getTraceId(): string | undefined {
  const span = getCurrentSpan();
  if (span) {
    const spanContext = span.spanContext();
    return spanContext.traceId;
  }
  return undefined;
}

/**
 * Get the current span ID from the active span.
 * Returns undefined if no span is active or tracing is disabled.
 */
export function getSpanId(): string | undefined {
  const span = getCurrentSpan();
  if (span) {
    const spanContext = span.spanContext();
    return spanContext.spanId;
  }
  return undefined;
}

/**
 * Check if the current span is being sampled (recorded).
 * Returns false if no span is active or tracing is disabled.
 */
export function isSpanSampled(): boolean {
  const span = getCurrentSpan();
  if (span) {
    const spanContext = span.spanContext();
    return (spanContext.traceFlags & 0x01) === 0x01;
  }
  return false;
}
