import { MeterProvider } from '@opentelemetry/sdk-metrics';
import { PrometheusExporter } from '@opentelemetry/exporter-prometheus';
import { logger } from '../logging/winston-logger';

/**
 * Prometheus Metrics Configuration
 *
 * Sets up OpenTelemetry Metrics API with Prometheus exporter.
 * Exposes metrics on /metrics endpoint for Prometheus scraping.
 *
 * Environment Variables:
 * - METRICS_ENABLED: Enable/disable metrics collection (default: true)
 * - METRICS_HOST: Host interface for the metrics endpoint (default: all interfaces)
 * - METRICS_PORT: Port for Prometheus metrics endpoint (default: 9464)
 * - METRICS_PREFIX: Prefix for all metrics (default: flowforge_api_)
 */

let meterProvider: MeterProvider | null = null;
let prometheusExporter: PrometheusExporter | null = null;

export interface MetricsConfig {
  enabled: boolean;
  host?: string;
  port: number;
  prefix: string;
}

/**
 * Get metrics configuration from environment
 */
function getMetricsConfig(): MetricsConfig {
  return {
    enabled: process.env.METRICS_ENABLED !== 'false',
    host: process.env.METRICS_HOST || process.env.HOST,
    port: parseInt(process.env.METRICS_PORT || '9464', 10),
    prefix: process.env.METRICS_PREFIX || 'flowforge_api_',
  };
}

/**
 * Initialize OpenTelemetry Metrics with Prometheus exporter
 */
export function initializeMetrics(): void {
  const config = getMetricsConfig();

  if (!config.enabled) {
    logger.info('[Metrics] Metrics collection is disabled');
    return;
  }

  try {
    // Set service name and version as environment variables for OpenTelemetry SDK
    const serviceName = process.env.SERVICE_NAME || 'flowforge-api';
    const serviceVersion = process.env.npm_package_version || '1.0.0';

    // OpenTelemetry SDK will automatically pick these up
    if (!process.env.OTEL_SERVICE_NAME) {
      process.env.OTEL_SERVICE_NAME = serviceName;
    }
    if (!process.env.OTEL_SERVICE_VERSION) {
      process.env.OTEL_SERVICE_VERSION = serviceVersion;
    }

    // Create Prometheus exporter
    // This starts an HTTP server on the configured port to expose /metrics
    prometheusExporter = new PrometheusExporter(
      {
        host: config.host,
        port: config.port,
        prefix: config.prefix,
      },
      () => {
        logger.info(
          `[Metrics] Prometheus metrics endpoint available at http://localhost:${config.port}/metrics`,
        );
      },
    );

    // Create MeterProvider with Prometheus exporter
    // PrometheusExporter is a MetricReader itself, so we pass it directly
    meterProvider = new MeterProvider({
      readers: [prometheusExporter],
    });

    logger.info('[Metrics] OpenTelemetry Metrics initialized successfully');
  } catch (error) {
    logger.error('Failed to initialize metrics', { error });
  }
}

/**
 * Get the global MeterProvider instance
 */
export function getMeterProvider(): MeterProvider | null {
  return meterProvider;
}

/**
 * Get a named meter for creating instruments
 *
 * @param name - Meter name (typically the module or feature name)
 * @param version - Optional version string
 */
export function getMeter(name: string, version?: string) {
  if (!meterProvider) {
    throw new Error('MeterProvider not initialized. Call initializeMetrics() first.');
  }

  return meterProvider.getMeter(name, version);
}

/**
 * Shutdown metrics provider and stop Prometheus server
 */
export async function shutdownMetrics(): Promise<void> {
  if (meterProvider) {
    await meterProvider.shutdown();
    logger.info('[Metrics] Metrics provider shut down');
    meterProvider = null;
  }

  if (prometheusExporter) {
    await prometheusExporter.shutdown();
    logger.info('[Metrics] Prometheus exporter shut down');
    prometheusExporter = null;
  }
}
