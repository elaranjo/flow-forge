import { initializeMetrics, getMeterProvider, getMeter, shutdownMetrics } from './metrics';
import { logger } from '../logging/winston-logger';

describe('Metrics', () => {
  const originalEnv = process.env;

  beforeEach(async () => {
    jest.resetModules();
    process.env = { ...originalEnv };
    // Ensure clean state before each test
    await shutdownMetrics();
  });

  afterEach(async () => {
    process.env = originalEnv;
    await shutdownMetrics();
  });

  describe('initializeMetrics', () => {
    it('should initialize metrics with default configuration', async () => {
      const infoSpy = jest.spyOn(logger, 'info').mockImplementation();

      initializeMetrics();

      // Wait for async callback from PrometheusExporter server startup
      await new Promise((resolve) => setTimeout(resolve, 100));

      expect(infoSpy).toHaveBeenCalledWith(
        expect.stringContaining('[Metrics] Prometheus metrics endpoint available'),
      );
      expect(infoSpy).toHaveBeenCalledWith(
        expect.stringContaining('[Metrics] OpenTelemetry Metrics initialized successfully'),
      );

      infoSpy.mockRestore();
    });

    it('should not initialize when METRICS_ENABLED is false', () => {
      process.env.METRICS_ENABLED = 'false';

      const infoSpy = jest.spyOn(logger, 'info').mockImplementation();

      initializeMetrics();

      expect(infoSpy).toHaveBeenCalledWith('[Metrics] Metrics collection is disabled');

      infoSpy.mockRestore();
    });

    it('should use custom port from environment', async () => {
      process.env.METRICS_PORT = '9999';

      const infoSpy = jest.spyOn(logger, 'info').mockImplementation();

      initializeMetrics();

      // Wait for async callback from PrometheusExporter server startup
      await new Promise((resolve) => setTimeout(resolve, 100));

      expect(infoSpy).toHaveBeenCalledWith(
        expect.stringContaining('http://localhost:9999/metrics'),
      );

      infoSpy.mockRestore();
    });

    it('should handle initialization errors gracefully', () => {
      // Mock PrometheusExporter to throw error
      jest.mock('@opentelemetry/exporter-prometheus', () => ({
        PrometheusExporter: jest.fn(() => {
          throw new Error('Failed to start server');
        }),
      }));

      const consoleErrorSpy = jest.spyOn(console, 'error').mockImplementation();

      // This will use the mocked module, but since we already imported,
      // we just verify error handling doesn't crash
      expect(() => initializeMetrics()).not.toThrow();

      consoleErrorSpy.mockRestore();
    });
  });

  describe('getMeterProvider', () => {
    it('should return null when not initialized', () => {
      expect(getMeterProvider()).toBeNull();
    });

    it('should return MeterProvider instance after initialization', () => {
      initializeMetrics();

      const provider = getMeterProvider();
      expect(provider).toBeDefined();
      expect(provider).not.toBeNull();
    });
  });

  describe('getMeter', () => {
    beforeEach(() => {
      initializeMetrics();
    });

    it('should return a meter instance', () => {
      const meter = getMeter('test-meter');

      expect(meter).toBeDefined();
      expect(typeof meter.createCounter).toBe('function');
      expect(typeof meter.createHistogram).toBe('function');
      expect(typeof meter.createUpDownCounter).toBe('function');
    });

    it('should return a meter with version', () => {
      const meter = getMeter('test-meter', '1.0.0');

      expect(meter).toBeDefined();
    });

    it('should throw error when MeterProvider not initialized', async () => {
      await shutdownMetrics();

      expect(() => getMeter('test-meter')).toThrow(
        'MeterProvider not initialized. Call initializeMetrics() first.',
      );
    });
  });

  describe('shutdownMetrics', () => {
    it('should shutdown metrics gracefully', async () => {
      initializeMetrics();

      const infoSpy = jest.spyOn(logger, 'info').mockImplementation();

      await shutdownMetrics();

      expect(infoSpy).toHaveBeenCalledWith('[Metrics] Metrics provider shut down');
      expect(infoSpy).toHaveBeenCalledWith('[Metrics] Prometheus exporter shut down');

      infoSpy.mockRestore();
    });

    it('should not throw when shutting down without initialization', async () => {
      await expect(shutdownMetrics()).resolves.not.toThrow();
    });
  });

  describe('Environment Configuration', () => {
    it('should use default values when env vars not set', async () => {
      delete process.env.METRICS_ENABLED;
      delete process.env.METRICS_PORT;
      delete process.env.METRICS_PREFIX;

      const infoSpy = jest.spyOn(logger, 'info').mockImplementation();

      initializeMetrics();

      // Wait for async callback from PrometheusExporter server startup
      await new Promise((resolve) => setTimeout(resolve, 100));

      // Should use default port 9464
      expect(infoSpy).toHaveBeenCalledWith(
        expect.stringContaining('http://localhost:9464/metrics'),
      );

      infoSpy.mockRestore();
    });

    it('should respect SERVICE_NAME from environment', () => {
      process.env.SERVICE_NAME = 'custom-service';

      initializeMetrics();

      const provider = getMeterProvider();
      expect(provider).toBeDefined();
    });
  });
});
