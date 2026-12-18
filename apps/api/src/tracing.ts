import { NodeSDK } from '@opentelemetry/sdk-node';
import { getNodeAutoInstrumentations } from '@opentelemetry/auto-instrumentations-node';
import { OTLPTraceExporter } from '@opentelemetry/exporter-trace-otlp-http';
import { ATTR_SERVICE_NAME, ATTR_SERVICE_VERSION } from '@opentelemetry/semantic-conventions';
import { Logger } from '@nestjs/common';
import { W3CTraceContextPropagator } from '@opentelemetry/core';
import { B3Propagator, B3InjectEncoding } from '@opentelemetry/propagator-b3';
import { CompositePropagator } from '@opentelemetry/core';

/**
 * OpenTelemetry Tracing Setup
 *
 * Initializes distributed tracing for the FlowForge API with:
 * - Automatic instrumentation (HTTP, PostgreSQL, Redis, etc.)
 * - OTLP exporter to Jaeger/Tempo
 * - Service identification and versioning
 * - Trace context propagation (W3C + B3)
 * - Graceful shutdown handling
 *
 * Trace Context Propagation:
 * - W3C Trace Context (traceparent, tracestate headers) - Standard
 * - B3 Multi-Header (X-B3-TraceId, X-B3-SpanId, etc.) - Zipkin compatibility
 *
 * Propagation is automatic for:
 * - HTTP/HTTPS requests (incoming and outgoing)
 * - Express middleware
 * - NestJS controllers
 *
 * Configuration via environment variables:
 * - OTEL_ENABLED: Enable/disable tracing (default: false)
 * - OTEL_EXPORTER_OTLP_ENDPOINT: OTLP collector endpoint (default: http://localhost:4318/v1/traces)
 * - OTEL_SERVICE_NAME: Service name (default: flowforge-api)
 * - npm_package_version: Service version from package.json
 */

const logger = new Logger('OpenTelemetry');

let sdk: NodeSDK | null = null;

/**
 * Initialize OpenTelemetry SDK with automatic instrumentation.
 *
 * This should be called as early as possible in the application lifecycle,
 * ideally before any other imports that might be instrumented.
 */
export function initializeTracing(): void {
  const isEnabled = process.env.OTEL_ENABLED === 'true';

  if (!isEnabled) {
    logger.log('OpenTelemetry tracing is disabled. Set OTEL_ENABLED=true to enable.');
    return;
  }

  try {
    const serviceName = process.env.OTEL_SERVICE_NAME || 'flowforge-api';
    const serviceVersion = process.env.npm_package_version || '0.0.0';
    const otlpEndpoint = process.env.OTEL_EXPORTER_OTLP_ENDPOINT || 'http://localhost:4318/v1/traces';

    logger.log(`Initializing OpenTelemetry for ${serviceName}@${serviceVersion}`);
    logger.log(`OTLP endpoint: ${otlpEndpoint}`);

    // Create OTLP trace exporter
    const traceExporter = new OTLPTraceExporter({
      url: otlpEndpoint,
      // Headers for authentication (if needed)
      // headers: { 'Authorization': 'Bearer token' },
    });

    // Set service version as environment variable for SDK to pick up
    process.env.OTEL_SERVICE_VERSION = serviceVersion;

    // Configure trace context propagators
    // W3C Trace Context is the standard, B3 for compatibility with Zipkin/legacy systems
    const propagator = new CompositePropagator({
      propagators: [
        new W3CTraceContextPropagator(),
        new B3Propagator({ injectEncoding: B3InjectEncoding.MULTI_HEADER }),
      ],
    });

    // Initialize SDK with automatic instrumentation
    sdk = new NodeSDK({
      serviceName,
      traceExporter,
      textMapPropagator: propagator,
      instrumentations: [
        getNodeAutoInstrumentations({
          // Configure automatic instrumentation
          '@opentelemetry/instrumentation-fs': {
            enabled: false, // Disable file system instrumentation (too noisy)
          },
          '@opentelemetry/instrumentation-http': {
            enabled: true,
          },
          '@opentelemetry/instrumentation-express': {
            enabled: true,
          },
          '@opentelemetry/instrumentation-nestjs-core': {
            enabled: true,
          },
          '@opentelemetry/instrumentation-pg': {
            enabled: true,
            enhancedDatabaseReporting: true,
          },
        }),
      ],
    });

    // Start the SDK
    sdk.start();

    logger.log('OpenTelemetry tracing initialized successfully');

    // Handle graceful shutdown
    process.on('SIGTERM', () => {
      shutdownTracing()
        .then(() => logger.log('OpenTelemetry shut down successfully'))
        .catch((error) => logger.error('Error shutting down OpenTelemetry', error));
    });
  } catch (error) {
    // Ensure sdk is null if initialization failed
    sdk = null;
    logger.error('Failed to initialize OpenTelemetry tracing', error);
    // Don't throw - allow app to start even if tracing fails
  }
}

/**
 * Gracefully shutdown OpenTelemetry SDK.
 *
 * This flushes any pending spans and closes connections to the collector.
 * Should be called during application shutdown.
 */
export async function shutdownTracing(): Promise<void> {
  if (sdk) {
    try {
      await sdk.shutdown();
      logger.log('OpenTelemetry SDK shut down gracefully');
    } catch (error) {
      logger.error('Error during OpenTelemetry shutdown', error);
      throw error;
    }
  }
}

/**
 * Check if tracing is enabled and initialized.
 */
export function isTracingEnabled(): boolean {
  return sdk !== null && process.env.OTEL_ENABLED === 'true';
}
