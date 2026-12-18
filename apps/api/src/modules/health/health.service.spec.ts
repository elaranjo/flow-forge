import { Test, TestingModule } from '@nestjs/testing';
import { ConfigService } from '@nestjs/config';
import { CACHE_MANAGER } from '@nestjs/cache-manager';
import type { Cache } from 'cache-manager';
import { Connection } from '@temporalio/client';
import { HealthService } from './health.service';
import { PrismaService } from '../../prisma/prisma.service';

jest.mock('@temporalio/client', () => ({
  Connection: { connect: jest.fn() },
}));

const mockConnection = jest.mocked(Connection.connect);

describe('HealthService', () => {
  let service: HealthService;
  let prisma: jest.Mocked<PrismaService>;
  let config: jest.Mocked<ConfigService>;
  let cache: jest.Mocked<Cache>;
  const cacheStore = new Map<string, any>();

  beforeEach(async () => {
    cacheStore.clear();

    // Mock global.fetch so LLM liveness checks don't hit real providers.
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
    }) as unknown as typeof fetch;

    const mockPrisma = {
      $queryRaw: jest.fn(),
    };

    const mockConfig = {
      get: jest.fn(),
    };

    const mockCache: Partial<Cache> = {
      get: jest.fn(async (key: string) => cacheStore.get(key)),
      set: jest.fn(
        async (key: string, value: any) => {
          cacheStore.set(key, value);
          return value;
        },
      ) as Cache['set'],
    };

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        HealthService,
        { provide: PrismaService, useValue: mockPrisma },
        { provide: ConfigService, useValue: mockConfig },
        { provide: CACHE_MANAGER, useValue: mockCache },
      ],
    }).compile();

    service = module.get<HealthService>(HealthService);
    prisma = module.get(PrismaService);
    config = module.get(ConfigService);
    cache = module.get(CACHE_MANAGER);

    // Default config returns
    config.get.mockImplementation((key: string) => {
      const defaults: Record<string, any> = {
        npm_package_version: '1.0.0',
        ENCRYPTION_KEY: 'a'.repeat(32),
      };
      return defaults[key];
    });

    mockConnection.mockReset();
  });

  // ───────────────────────────────────────────────────────────────────────────
  // Liveness Probe
  // ───────────────────────────────────────────────────────────────────────────

  describe('isLive', () => {
    it('should always return true when app is running', async () => {
      const result = await service.isLive();

      expect(result).toBe(true);
    });

    it('should not depend on external services', async () => {
      // Even if database is down, liveness should be true
      prisma.$queryRaw.mockRejectedValueOnce(new Error('Database down'));

      const result = await service.isLive();

      expect(result).toBe(true);
    });
  });

  // ───────────────────────────────────────────────────────────────────────────
  // Readiness Probe
  // ───────────────────────────────────────────────────────────────────────────

  describe('isReady', () => {
    it('should return ready when database is up', async () => {
      prisma.$queryRaw.mockResolvedValueOnce([{ 1: 1 }]);

      const result = await service.isReady();

      expect(result.ready).toBe(true);
      expect(result.reason).toBeUndefined();
    });

    it('should return not ready when database is down', async () => {
      prisma.$queryRaw.mockRejectedValueOnce(new Error('Connection failed'));

      const result = await service.isReady();

      expect(result.ready).toBe(false);
      expect(result.reason).toContain('Database is down');
    });

    it('should include error details in reason', async () => {
      prisma.$queryRaw.mockRejectedValueOnce(new Error('Connection timeout'));

      const result = await service.isReady();

      expect(result.ready).toBe(false);
      expect(result.reason).toContain('Connection timeout');
    });
  });

  // ───────────────────────────────────────────────────────────────────────────
  // Database Health Check
  // ───────────────────────────────────────────────────────────────────────────

  describe('checkDatabase', () => {
    it('should return up status when database is healthy', async () => {
      prisma.$queryRaw.mockResolvedValueOnce([{ 1: 1 }]); // Health check query
      prisma.$queryRaw.mockResolvedValueOnce([{ count: BigInt(5) }]); // Pool metrics query

      const result = await service.check();

      expect(result.checks.database.status).toBe('up');
      expect(result.checks.database.latency).toBeGreaterThanOrEqual(0);
      expect(result.checks.database.metadata).toBeDefined();
      expect(result.checks.database.metadata?.activeConnections).toBe(5);
      expect(result.status).toBe('ok');
    });

    it('should return down status when database connection fails', async () => {
      prisma.$queryRaw.mockRejectedValueOnce(new Error('Connection refused'));

      const result = await service.check();

      expect(result.checks.database.status).toBe('down');
      expect(result.checks.database.error).toContain('Connection refused');
      expect(result.status).toBe('down'); // Database down = system down
    });

    it('should measure database latency', async () => {
      prisma.$queryRaw.mockImplementation(
        () => new Promise((resolve) => setTimeout(() => resolve([{ 1: 1 }]), 50)) as any,
      );

      const result = await service.check();

      expect(result.checks.database.status).toBe('up');
      expect(result.checks.database.latency).toBeGreaterThanOrEqual(50);
    });

    it('should return degraded when latency is high', async () => {
      // Simulate slow database (>1000ms)
      prisma.$queryRaw
        .mockImplementationOnce(
          () => new Promise((resolve) => setTimeout(() => resolve([{ 1: 1 }]), 1100)) as any,
        )
        .mockResolvedValueOnce([{ count: BigInt(5) }]); // Pool metrics

      const result = await service.check();

      expect(result.checks.database.status).toBe('degraded');
      expect(result.checks.database.latency).toBeGreaterThan(1000);
    });

    it('should include pool metrics when available', async () => {
      prisma.$queryRaw
        .mockResolvedValueOnce([{ 1: 1 }]) // Health check
        .mockResolvedValueOnce([{ count: BigInt(10) }]); // Pool metrics

      const result = await service.check();

      expect(result.checks.database.metadata?.activeConnections).toBe(10);
      expect(result.checks.database.metadata?.message).toContain('10 active connection');
    });
  });

  // ───────────────────────────────────────────────────────────────────────────
  // Redis Health Check
  // ───────────────────────────────────────────────────────────────────────────

  describe('checkRedis', () => {
    it('should include Redis check when configured', async () => {
      config.get.mockImplementation((key: string) => {
        if (key === 'REDIS_URL') return 'redis://localhost:6379';
        if (key === 'npm_package_version') return '1.0.0';
        if (key === 'ENCRYPTION_KEY') return 'a'.repeat(32);
        return undefined;
      });

      prisma.$queryRaw.mockResolvedValueOnce([{ 1: 1 }]);

      const result = await service.check();

      expect(result.checks.redis).toBeDefined();
      expect(result.checks.redis?.status).toBe('up');
      expect(cache.set).toHaveBeenCalled();
      expect(cache.get).toHaveBeenCalled();
    });

    it('should not include Redis check when not configured', async () => {
      config.get.mockImplementation((key: string) => {
        if (key === 'npm_package_version') return '1.0.0';
        if (key === 'ENCRYPTION_KEY') return 'a'.repeat(32);
        return undefined;
      });

      prisma.$queryRaw.mockResolvedValueOnce([{ 1: 1 }]);

      const result = await service.check();

      expect(result.checks.redis).toBeUndefined();
    });

    it('should report degraded when Redis is unavailable', async () => {
      config.get.mockImplementation((key: string) => {
        if (key === 'REDIS_URL') return 'redis://localhost:6379';
        if (key === 'npm_package_version') return '1.0.0';
        if (key === 'ENCRYPTION_KEY') return 'a'.repeat(32);
        return undefined;
      });

      prisma.$queryRaw.mockResolvedValueOnce([{ 1: 1 }]);
      (cache.set as jest.Mock).mockRejectedValueOnce(new Error('Redis connection refused'));

      const result = await service.check();

      expect(result.checks.redis?.status).toBe('degraded');
      expect(result.checks.redis?.error).toContain('Redis connection refused');
    });

    it('should report degraded when Redis round-trip value mismatches', async () => {
      config.get.mockImplementation((key: string) => {
        if (key === 'REDIS_URL') return 'redis://localhost:6379';
        if (key === 'npm_package_version') return '1.0.0';
        if (key === 'ENCRYPTION_KEY') return 'a'.repeat(32);
        return undefined;
      });

      prisma.$queryRaw.mockResolvedValueOnce([{ 1: 1 }]);

      (cache.get as jest.Mock).mockResolvedValueOnce('stale-value');

      const result = await service.check();

      expect(result.checks.redis?.status).toBe('degraded');
      expect(result.checks.redis?.error).toContain('value mismatch');
    });

    it('should report degraded when Redis latency is high', async () => {
      config.get.mockImplementation((key: string) => {
        if (key === 'REDIS_URL') return 'redis://localhost:6379';
        if (key === 'npm_package_version') return '1.0.0';
        if (key === 'ENCRYPTION_KEY') return 'a'.repeat(32);
        return undefined;
      });

      prisma.$queryRaw.mockResolvedValueOnce([{ 1: 1 }]);

      (cache.set as jest.Mock).mockImplementationOnce(async () => {
        await new Promise((r) => setTimeout(r, 120));
      });

      const result = await service.check();

      expect(result.checks.redis?.status).toBe('degraded');
      expect(result.checks.redis?.latency).toBeGreaterThan(100);
    });
  });

  // ───────────────────────────────────────────────────────────────────────────
  // LLM Providers Health Check
  // ───────────────────────────────────────────────────────────────────────────

  describe('checkLLMProviders', () => {
    it('should check OpenAI when API key is configured', async () => {
      config.get.mockImplementation((key: string) => {
        if (key === 'OPENAI_API_KEY') return 'sk-test123';
        if (key === 'npm_package_version') return '1.0.0';
        if (key === 'ENCRYPTION_KEY') return 'a'.repeat(32);
        return undefined;
      });

      prisma.$queryRaw
        .mockResolvedValueOnce([{ 1: 1 }]) // Health check
        .mockResolvedValueOnce([{ count: BigInt(5) }]); // Pool metrics

      const result = await service.check();

      expect(result.checks.llm_providers).toBeDefined();
      expect(result.checks.llm_providers?.openai).toBeDefined();
      expect(result.checks.llm_providers?.openai?.status).toBe('up');
      expect(result.checks.llm_providers?.openai?.metadata?.keyFormat).toBe('valid');
    });

    it('should return down when OpenAI key has invalid format', async () => {
      config.get.mockImplementation((key: string) => {
        if (key === 'OPENAI_API_KEY') return 'invalid-key';
        if (key === 'npm_package_version') return '1.0.0';
        if (key === 'ENCRYPTION_KEY') return 'a'.repeat(32);
        return undefined;
      });

      prisma.$queryRaw
        .mockResolvedValueOnce([{ 1: 1 }])
        .mockResolvedValueOnce([{ count: BigInt(5) }]);

      const result = await service.check();

      expect(result.checks.llm_providers?.openai?.status).toBe('down');
      expect(result.checks.llm_providers?.openai?.error).toContain('invalid format');
    });

    it('should check Anthropic when API key is configured', async () => {
      config.get.mockImplementation((key: string) => {
        if (key === 'ANTHROPIC_API_KEY') return 'sk-ant-test123';
        if (key === 'npm_package_version') return '1.0.0';
        if (key === 'ENCRYPTION_KEY') return 'a'.repeat(32);
        return undefined;
      });

      prisma.$queryRaw
        .mockResolvedValueOnce([{ 1: 1 }])
        .mockResolvedValueOnce([{ count: BigInt(5) }]);

      const result = await service.check();

      expect(result.checks.llm_providers).toBeDefined();
      expect(result.checks.llm_providers?.anthropic).toBeDefined();
      expect(result.checks.llm_providers?.anthropic?.status).toBe('up');
      expect(result.checks.llm_providers?.anthropic?.metadata?.keyFormat).toBe('valid');
    });

    it('should return down when Anthropic key has invalid format', async () => {
      config.get.mockImplementation((key: string) => {
        if (key === 'ANTHROPIC_API_KEY') return 'invalid-key';
        if (key === 'npm_package_version') return '1.0.0';
        if (key === 'ENCRYPTION_KEY') return 'a'.repeat(32);
        return undefined;
      });

      prisma.$queryRaw
        .mockResolvedValueOnce([{ 1: 1 }])
        .mockResolvedValueOnce([{ count: BigInt(5) }]);

      const result = await service.check();

      expect(result.checks.llm_providers?.anthropic?.status).toBe('down');
      expect(result.checks.llm_providers?.anthropic?.error).toContain('invalid format');
    });

    it('should check both providers when both are configured', async () => {
      config.get.mockImplementation((key: string) => {
        if (key === 'OPENAI_API_KEY') return 'sk-test123';
        if (key === 'ANTHROPIC_API_KEY') return 'sk-ant-test123';
        if (key === 'npm_package_version') return '1.0.0';
        if (key === 'ENCRYPTION_KEY') return 'a'.repeat(32);
        return undefined;
      });

      prisma.$queryRaw.mockResolvedValueOnce([{ 1: 1 }]);

      const result = await service.check();

      expect(result.checks.llm_providers?.openai?.status).toBe('up');
      expect(result.checks.llm_providers?.anthropic?.status).toBe('up');
    });

    it('should report degraded when OpenAI liveness call fails', async () => {
      config.get.mockImplementation((key: string) => {
        if (key === 'OPENAI_API_KEY') return 'sk-test123';
        if (key === 'npm_package_version') return '1.0.0';
        if (key === 'ENCRYPTION_KEY') return 'a'.repeat(32);
        return undefined;
      });

      (global.fetch as jest.Mock).mockResolvedValueOnce({
        ok: false,
        status: 503,
      });

      prisma.$queryRaw
        .mockResolvedValueOnce([{ 1: 1 }])
        .mockResolvedValueOnce([{ count: BigInt(5) }]);

      const result = await service.check();

      expect(result.checks.llm_providers?.openai?.status).toBe('degraded');
      expect(result.checks.llm_providers?.openai?.error).toContain('unreachable');
    });

    it('should return down when OpenAI key is missing', async () => {
      config.get.mockImplementation((key: string) => {
        if (key === 'OPENAI_API_KEY') return '';
        if (key === 'npm_package_version') return '1.0.0';
        if (key === 'ENCRYPTION_KEY') return 'a'.repeat(32);
        return undefined;
      });

      prisma.$queryRaw.mockResolvedValueOnce([{ 1: 1 }]);

      const result = await service.check();

      // OpenAI key configured but empty should not be checked
      expect(result.checks.llm_providers).toBeUndefined();
    });

    it('should report degraded when Anthropic liveness call fails', async () => {
      config.get.mockImplementation((key: string) => {
        if (key === 'ANTHROPIC_API_KEY') return 'sk-ant-test123';
        if (key === 'npm_package_version') return '1.0.0';
        if (key === 'ENCRYPTION_KEY') return 'a'.repeat(32);
        return undefined;
      });

      (global.fetch as jest.Mock).mockResolvedValueOnce({
        ok: false,
        status: 503,
      });

      prisma.$queryRaw
        .mockResolvedValueOnce([{ 1: 1 }])
        .mockResolvedValueOnce([{ count: BigInt(5) }]);

      const result = await service.check();

      expect(result.checks.llm_providers?.anthropic?.status).toBe('degraded');
      expect(result.checks.llm_providers?.anthropic?.error).toContain('unreachable');
    });

    it('should report degraded when OpenAI fetch throws', async () => {
      config.get.mockImplementation((key: string) => {
        if (key === 'OPENAI_API_KEY') return 'sk-test123';
        if (key === 'npm_package_version') return '1.0.0';
        if (key === 'ENCRYPTION_KEY') return 'a'.repeat(32);
        return undefined;
      });

      (global.fetch as jest.Mock).mockRejectedValueOnce(new Error('network down'));

      prisma.$queryRaw
        .mockResolvedValueOnce([{ 1: 1 }])
        .mockResolvedValueOnce([{ count: BigInt(5) }]);

      const result = await service.check();

      expect(result.checks.llm_providers?.openai?.status).toBe('degraded');
      expect(result.checks.llm_providers?.openai?.error).toContain('network down');
    });

    it('should report degraded when Anthropic fetch throws', async () => {
      config.get.mockImplementation((key: string) => {
        if (key === 'ANTHROPIC_API_KEY') return 'sk-ant-test123';
        if (key === 'npm_package_version') return '1.0.0';
        if (key === 'ENCRYPTION_KEY') return 'a'.repeat(32);
        return undefined;
      });

      (global.fetch as jest.Mock).mockRejectedValueOnce(new Error('network down'));

      prisma.$queryRaw
        .mockResolvedValueOnce([{ 1: 1 }])
        .mockResolvedValueOnce([{ count: BigInt(5) }]);

      const result = await service.check();

      expect(result.checks.llm_providers?.anthropic?.status).toBe('degraded');
      expect(result.checks.llm_providers?.anthropic?.error).toContain('network down');
    });
  });

  // ───────────────────────────────────────────────────────────────────────────
  // Encryption Key Health Check
  // ───────────────────────────────────────────────────────────────────────────

  describe('checkEncryptionKey', () => {
    it('should return up when key is valid', async () => {
      config.get.mockImplementation((key: string) => {
        if (key === 'ENCRYPTION_KEY') return 'a'.repeat(32);
        if (key === 'npm_package_version') return '1.0.0';
        return undefined;
      });

      prisma.$queryRaw.mockResolvedValueOnce([{ 1: 1 }]);

      const result = await service.check();

      expect(result.checks.encryption_key).toBeDefined();
      expect(result.checks.encryption_key?.status).toBe('up');
    });

    it('should return down when key is too short', async () => {
      config.get.mockImplementation((key: string) => {
        if (key === 'ENCRYPTION_KEY') return 'short';
        if (key === 'npm_package_version') return '1.0.0';
        return undefined;
      });

      prisma.$queryRaw.mockResolvedValueOnce([{ 1: 1 }]);

      const result = await service.check();

      expect(result.checks.encryption_key?.status).toBe('down');
      expect(result.checks.encryption_key?.error).toContain('too short');
    });

    it('should return down when key is not configured', async () => {
      config.get.mockImplementation((key: string) => {
        if (key === 'ENCRYPTION_KEY') return '';
        if (key === 'npm_package_version') return '1.0.0';
        return undefined;
      });

      prisma.$queryRaw.mockResolvedValueOnce([{ 1: 1 }]);

      const result = await service.check();

      // Empty key means not configured, so check should not be included
      expect(result.checks.encryption_key).toBeUndefined();
    });
  });

  // ───────────────────────────────────────────────────────────────────────────
  // Temporal Health Check
  // ───────────────────────────────────────────────────────────────────────────

  describe('checkTemporal', () => {
    function mockTemporalUp() {
      mockConnection.mockResolvedValueOnce({
        healthService: { check: jest.fn().mockResolvedValue({ status: 1 }) },
        close: jest.fn().mockResolvedValue(undefined),
      } as any);
    }

    it('should return up when Temporal is reachable', async () => {
      config.get.mockImplementation((key: string) => {
        if (key === 'TEMPORAL_ADDRESS') return 'localhost:7233';
        if (key === 'npm_package_version') return '1.0.0';
        if (key === 'ENCRYPTION_KEY') return 'a'.repeat(32);
        return undefined;
      });

      mockTemporalUp();
      prisma.$queryRaw.mockResolvedValueOnce([{ 1: 1 }]);

      const result = await service.check();

      expect(result.checks.temporal).toBeDefined();
      expect(result.checks.temporal?.status).toBe('up');
      expect(result.checks.temporal?.metadata?.address).toBe('localhost:7233');
      expect(mockConnection).toHaveBeenCalled();
    });

    it('should not include Temporal check when not configured', async () => {
      config.get.mockImplementation((key: string) => {
        if (key === 'npm_package_version') return '1.0.0';
        if (key === 'ENCRYPTION_KEY') return 'a'.repeat(32);
        return undefined;
      });

      prisma.$queryRaw.mockResolvedValueOnce([{ 1: 1 }]);

      const result = await service.check();

      expect(result.checks.temporal).toBeUndefined();
      expect(mockConnection).not.toHaveBeenCalled();
    });

    it('should report degraded when Temporal is unreachable', async () => {
      config.get.mockImplementation((key: string) => {
        if (key === 'TEMPORAL_ADDRESS') return 'localhost:7233';
        if (key === 'npm_package_version') return '1.0.0';
        if (key === 'ENCRYPTION_KEY') return 'a'.repeat(32);
        return undefined;
      });

      mockConnection.mockRejectedValueOnce(new Error('Temporal connection refused'));
      prisma.$queryRaw.mockResolvedValueOnce([{ 1: 1 }]);

      const result = await service.check();

      expect(result.checks.temporal?.status).toBe('degraded');
      expect(result.checks.temporal?.error).toContain('Temporal connection refused');
    });

    it('should report degraded when Temporal health returns not serving', async () => {
      config.get.mockImplementation((key: string) => {
        if (key === 'TEMPORAL_ADDRESS') return 'localhost:7233';
        if (key === 'npm_package_version') return '1.0.0';
        if (key === 'ENCRYPTION_KEY') return 'a'.repeat(32);
        return undefined;
      });

      mockConnection.mockResolvedValueOnce({
        healthService: { check: jest.fn().mockResolvedValue({ status: 2 }) },
        close: jest.fn().mockResolvedValue(undefined),
      } as any);
      prisma.$queryRaw.mockResolvedValueOnce([{ 1: 1 }]);

      const result = await service.check();

      expect(result.checks.temporal?.status).toBe('degraded');
      expect(result.checks.temporal?.error).toContain('status: 2');
    });
  });

  // ───────────────────────────────────────────────────────────────────────────
  // Overall Status Calculation
  // ───────────────────────────────────────────────────────────────────────────

  describe('overall status calculation', () => {
    it('should return ok when all checks pass', async () => {
      config.get.mockImplementation((key: string) => {
        if (key === 'npm_package_version') return '1.0.0';
        if (key === 'ENCRYPTION_KEY') return 'a'.repeat(32);
        return undefined;
      });

      prisma.$queryRaw.mockResolvedValueOnce([{ 1: 1 }]);

      const result = await service.check();

      expect(result.status).toBe('ok');
    });

    it('should return down when database is down', async () => {
      prisma.$queryRaw.mockRejectedValueOnce(new Error('Connection failed'));

      const result = await service.check();

      expect(result.status).toBe('down');
    });

    it('should return degraded when non-critical component fails', async () => {
      config.get.mockImplementation((key: string) => {
        if (key === 'REDIS_URL') return 'redis://localhost';
        if (key === 'npm_package_version') return '1.0.0';
        if (key === 'ENCRYPTION_KEY') return 'short'; // Will fail
        return undefined;
      });

      prisma.$queryRaw.mockResolvedValueOnce([{ 1: 1 }]);

      const result = await service.check();

      expect(result.status).toBe('degraded');
      expect(result.checks.encryption_key?.status).toBe('down');
    });
  });

  // ───────────────────────────────────────────────────────────────────────────
  // Response Format
  // ───────────────────────────────────────────────────────────────────────────

  describe('response format', () => {
    it('should include version and uptime', async () => {
      config.get.mockImplementation((key: string) => {
        if (key === 'npm_package_version') return '1.2.3';
        if (key === 'ENCRYPTION_KEY') return 'a'.repeat(32);
        return undefined;
      });

      prisma.$queryRaw.mockResolvedValueOnce([{ 1: 1 }]);

      const result = await service.check();

      expect(result.version).toBe('1.2.3');
      expect(result.uptime).toBeGreaterThanOrEqual(0);
      expect(result.timestamp).toBeDefined();
    });

    it('should have correct response structure', async () => {
      config.get.mockImplementation((key: string) => {
        if (key === 'npm_package_version') return '1.0.0';
        if (key === 'ENCRYPTION_KEY') return 'a'.repeat(32);
        return undefined;
      });

      prisma.$queryRaw.mockResolvedValueOnce([{ 1: 1 }]);

      const result = await service.check();

      expect(result).toHaveProperty('status');
      expect(result).toHaveProperty('timestamp');
      expect(result).toHaveProperty('version');
      expect(result).toHaveProperty('uptime');
      expect(result).toHaveProperty('checks');
      expect(result.checks).toHaveProperty('database');
    });
  });
});
