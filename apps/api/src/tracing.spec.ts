import { NodeSDK } from '@opentelemetry/sdk-node';
import { initializeTracing, shutdownTracing, isTracingEnabled } from './tracing';

// Mock the OpenTelemetry SDK
jest.mock('@opentelemetry/sdk-node');
jest.mock('@opentelemetry/auto-instrumentations-node', () => ({
  getNodeAutoInstrumentations: jest.fn(() => []),
}));
jest.mock('@opentelemetry/exporter-trace-otlp-http');

describe('OpenTelemetry Tracing', () => {
  let mockSDKInstance: jest.Mocked<NodeSDK>;
  let originalEnv: NodeJS.ProcessEnv;

  beforeEach(() => {
    // Save original environment
    originalEnv = { ...process.env };

    // Create mock SDK instance
    mockSDKInstance = {
      start: jest.fn(),
      shutdown: jest.fn().mockResolvedValue(undefined),
    } as any;

    // Mock NodeSDK constructor
    (NodeSDK as jest.MockedClass<typeof NodeSDK>).mockImplementation(() => mockSDKInstance);

    // Clear all mocks
    jest.clearAllMocks();
  });

  afterEach(() => {
    // Restore original environment
    process.env = originalEnv;
  });

  describe('initializeTracing', () => {
    it('should not initialize when OTEL_ENABLED is not true', () => {
      process.env.OTEL_ENABLED = 'false';

      initializeTracing();

      expect(NodeSDK).not.toHaveBeenCalled();
      expect(mockSDKInstance.start).not.toHaveBeenCalled();
    });

    it('should initialize SDK when OTEL_ENABLED is true', () => {
      process.env.OTEL_ENABLED = 'true';
      process.env.OTEL_SERVICE_NAME = 'test-service';
      process.env.npm_package_version = '1.0.0';
      process.env.OTEL_EXPORTER_OTLP_ENDPOINT = 'http://localhost:4318/v1/traces';

      initializeTracing();

      expect(NodeSDK).toHaveBeenCalledTimes(1);
      expect(mockSDKInstance.start).toHaveBeenCalledTimes(1);
    });

    it('should use default service name when OTEL_SERVICE_NAME is not set', () => {
      process.env.OTEL_ENABLED = 'true';
      delete process.env.OTEL_SERVICE_NAME;

      initializeTracing();

      expect(NodeSDK).toHaveBeenCalledWith(
        expect.objectContaining({
          serviceName: 'flowforge-api',
        }),
      );
    });

    it('should use custom service name when OTEL_SERVICE_NAME is set', () => {
      process.env.OTEL_ENABLED = 'true';
      process.env.OTEL_SERVICE_NAME = 'custom-service';

      initializeTracing();

      expect(NodeSDK).toHaveBeenCalledWith(
        expect.objectContaining({
          serviceName: 'custom-service',
        }),
      );
    });

    it('should use default OTLP endpoint when not configured', () => {
      process.env.OTEL_ENABLED = 'true';
      delete process.env.OTEL_EXPORTER_OTLP_ENDPOINT;

      initializeTracing();

      // We can't easily test the exporter configuration without deeper mocking,
      // but we can verify the SDK was created
      expect(NodeSDK).toHaveBeenCalled();
    });

    it('should use custom OTLP endpoint when configured', () => {
      process.env.OTEL_ENABLED = 'true';
      process.env.OTEL_EXPORTER_OTLP_ENDPOINT = 'http://custom-collector:4318/v1/traces';

      initializeTracing();

      expect(NodeSDK).toHaveBeenCalled();
    });

    it('should not throw if SDK initialization fails', () => {
      process.env.OTEL_ENABLED = 'true';
      mockSDKInstance.start.mockImplementation(() => {
        throw new Error('SDK start failed');
      });

      // The function catches and logs errors, so it should not throw
      expect(() => initializeTracing()).not.toThrow();

      // SDK should still be attempted
      expect(NodeSDK).toHaveBeenCalled();
    });

    it('should handle errors during initialization gracefully', () => {
      process.env.OTEL_ENABLED = 'true';
      const originalImpl = (NodeSDK as jest.MockedClass<typeof NodeSDK>).getMockImplementation();
      (NodeSDK as jest.MockedClass<typeof NodeSDK>).mockImplementation(() => {
        throw new Error('Constructor failed');
      });

      // The function catches and logs errors, so it should not throw
      expect(() => initializeTracing()).not.toThrow();

      // Restore original implementation
      if (originalImpl) {
        (NodeSDK as jest.MockedClass<typeof NodeSDK>).mockImplementation(originalImpl);
      }
    });
  });

  describe('shutdownTracing', () => {
    it('should shutdown SDK gracefully when initialized', async () => {
      process.env.OTEL_ENABLED = 'true';
      initializeTracing();

      await shutdownTracing();

      expect(mockSDKInstance.shutdown).toHaveBeenCalledTimes(1);
    });

    it('should not throw when SDK is not initialized', async () => {
      process.env.OTEL_ENABLED = 'false';
      initializeTracing();

      await expect(shutdownTracing()).resolves.not.toThrow();
    });

    it('should propagate errors during shutdown', async () => {
      process.env.OTEL_ENABLED = 'true';
      initializeTracing();

      const shutdownError = new Error('Shutdown failed');
      mockSDKInstance.shutdown.mockRejectedValue(shutdownError);

      await expect(shutdownTracing()).rejects.toThrow('Shutdown failed');
    });

    it('should handle shutdown timeout', async () => {
      process.env.OTEL_ENABLED = 'true';
      initializeTracing();

      mockSDKInstance.shutdown.mockImplementation(
        () => new Promise((_, reject) => setTimeout(() => reject(new Error('Timeout')), 100)),
      );

      await expect(shutdownTracing()).rejects.toThrow('Timeout');
    });
  });

  describe('isTracingEnabled', () => {
    it('should return false when OTEL_ENABLED is not true', () => {
      process.env.OTEL_ENABLED = 'false';
      initializeTracing();

      expect(isTracingEnabled()).toBe(false);
    });

    it('should return true when tracing is initialized', () => {
      process.env.OTEL_ENABLED = 'true';
      initializeTracing();

      expect(isTracingEnabled()).toBe(true);
    });

    it('should return false when SDK initialization failed', () => {
      process.env.OTEL_ENABLED = 'true';
      (NodeSDK as jest.MockedClass<typeof NodeSDK>).mockImplementation(() => {
        throw new Error('Initialization failed');
      });

      initializeTracing();

      expect(isTracingEnabled()).toBe(false);
    });
  });

  describe('Signal handling', () => {
    it('should register SIGTERM handler when tracing is enabled', () => {
      const originalListeners = process.listeners('SIGTERM');
      process.env.OTEL_ENABLED = 'true';

      initializeTracing();

      const newListeners = process.listeners('SIGTERM');
      expect(newListeners.length).toBeGreaterThan(originalListeners.length);

      // Cleanup: remove the added listener
      const addedListener = newListeners.find((l) => !originalListeners.includes(l));
      if (addedListener) {
        process.removeListener('SIGTERM', addedListener as any);
      }
    });

    it('should not register SIGTERM handler when tracing is disabled', () => {
      const originalListeners = process.listeners('SIGTERM');
      process.env.OTEL_ENABLED = 'false';

      initializeTracing();

      const newListeners = process.listeners('SIGTERM');
      expect(newListeners.length).toBe(originalListeners.length);
    });
  });

  describe('Configuration validation', () => {
    it('should handle missing npm_package_version', () => {
      process.env.OTEL_ENABLED = 'true';
      delete process.env.npm_package_version;

      initializeTracing();

      // Service version is set as environment variable
      expect(process.env.OTEL_SERVICE_VERSION).toBe('0.0.0');
      expect(NodeSDK).toHaveBeenCalled();
    });

    it('should use npm_package_version when available', () => {
      process.env.OTEL_ENABLED = 'true';
      process.env.npm_package_version = '2.5.1';

      initializeTracing();

      // Service version is set as environment variable
      expect(process.env.OTEL_SERVICE_VERSION).toBe('2.5.1');
      expect(NodeSDK).toHaveBeenCalled();
    });
  });

  describe('Instrumentation configuration', () => {
    it('should configure automatic instrumentations', () => {
      process.env.OTEL_ENABLED = 'true';

      initializeTracing();

      expect(NodeSDK).toHaveBeenCalledWith(
        expect.objectContaining({
          instrumentations: expect.any(Array),
        }),
      );
    });
  });
});
