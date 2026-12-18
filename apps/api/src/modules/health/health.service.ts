import { Inject, Injectable, Logger } from '@nestjs/common';
import { CACHE_MANAGER } from '@nestjs/cache-manager';
import type { Cache } from 'cache-manager';
import { Connection } from '@temporalio/client';
import { PrismaService } from '../../prisma/prisma.service';
import { ConfigService } from '@nestjs/config';

export type HealthStatus = 'up' | 'down' | 'degraded';

export interface ComponentHealth {
  status: HealthStatus;
  latency?: number;
  error?: string;
  metadata?: Record<string, any>;
}

export interface HealthCheckResult {
  status: 'ok' | 'degraded' | 'down';
  timestamp: string;
  version: string;
  uptime: number;
  checks: {
    database: ComponentHealth;
    redis?: ComponentHealth;
    encryption_key?: ComponentHealth;
    temporal?: ComponentHealth;
  };
}

/**
 * Health Check Service
 *
 * Provides comprehensive health checks for all system dependencies:
 * - Database connectivity and latency
 * - Redis availability
 * - LLM providers status
 * - Encryption key validation
 * - Temporal workflow server
 */
@Injectable()
export class HealthService {
  private readonly logger = new Logger(HealthService.name);
  private readonly startTime = Date.now();

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    @Inject(CACHE_MANAGER) private readonly cache: Cache,
  ) {}

  /**
   * Liveness probe - checks if the application is running.
   * Returns true if the process is alive and can handle requests.
   * This should be a lightweight check that doesn't depend on external services.
   */
  async isLive(): Promise<boolean> {
    // Simple check - if we can execute this, the app is alive
    return true;
  }

  /**
   * Readiness probe - checks if the application is ready to serve traffic.
   * Returns true only if critical dependencies (database) are available.
   * Kubernetes uses this to determine if the pod should receive traffic.
   */
  async isReady(): Promise<{ ready: boolean; reason?: string }> {
    try {
      // Check only critical dependencies
      const dbCheck = await this.checkDatabase();

      if (dbCheck.status !== 'up') {
        return {
          ready: false,
          reason: `Database is ${dbCheck.status}: ${dbCheck.error || 'unavailable'}`,
        };
      }

      return { ready: true };
    } catch (error) {
      return {
        ready: false,
        reason: error instanceof Error ? error.message : 'Unknown error during readiness check',
      };
    }
  }

  /**
   * Perform a comprehensive health check of all system components.
   */
  async check(): Promise<HealthCheckResult> {
    const checks: HealthCheckResult['checks'] = {
      database: await this.checkDatabase(),
    };

    // Optional checks based on configuration
    if (this.config.get('REDIS_URL') || this.config.get('REDIS_CONNECTION_STRING')) {
      checks.redis = await this.checkRedis();
    }

    // Check encryption key
    if (this.config.get('ENCRYPTION_KEY')) {
      checks.encryption_key = await this.checkEncryptionKey();
    }

    // Check Temporal
    if (this.config.get('TEMPORAL_ADDRESS')) {
      checks.temporal = await this.checkTemporal();
    }

    // Determine overall status
    const overallStatus = this.calculateOverallStatus(checks);

    return {
      status: overallStatus,
      timestamp: new Date().toISOString(),
      version: this.config.get('npm_package_version') || '0.0.0',
      uptime: Math.floor((Date.now() - this.startTime) / 1000),
      checks,
    };
  }

  /**
   * Check database connectivity, measure latency, and validate connection pool.
   *
   * Performs multiple checks:
   * - Connection availability (SELECT 1)
   * - Query latency measurement
   * - Connection pool metrics (if available)
   */
  private async checkDatabase(): Promise<ComponentHealth> {
    const startTime = Date.now();

    try {
      // Execute a simple query to test connection
      await this.prisma.$queryRaw`SELECT 1`;

      const latency = Date.now() - startTime;

      // Get connection pool metrics
      const poolMetrics = await this.getDatabasePoolMetrics();

      // Determine status based on latency
      let status: HealthStatus = 'up';
      if (latency > 1000) {
        // Latency > 1s indicates degraded performance
        status = 'degraded';
        this.logger.warn(`Database latency is high: ${latency}ms`);
      }

      return {
        status,
        latency,
        metadata: poolMetrics,
      };
    } catch (error) {
      this.logger.error('Database health check failed', error);

      return {
        status: 'down',
        error: error instanceof Error ? error.message : 'Database connection failed',
      };
    }
  }

  /**
   * Get database connection pool metrics.
   * Returns information about active connections and pool size.
   */
  private async getDatabasePoolMetrics(): Promise<Record<string, any>> {
    try {
      // Query pg_stat_activity to get connection count
      const result = await this.prisma
        .$queryRaw<Array<{ count: bigint }>>`SELECT COUNT(*) as count FROM pg_stat_activity WHERE datname = current_database()`;

      const activeConnections = Number(result[0]?.count || 0);

      return {
        activeConnections,
        // Note: Prisma doesn't expose pool size directly
        // This would need to be read from DATABASE_URL connection_limit parameter
        message: `${activeConnections} active connection(s)`,
      };
    } catch (error) {
      // Don't fail health check if we can't get metrics
      this.logger.debug('Could not retrieve pool metrics', error);
      return {
        message: 'Pool metrics unavailable',
      };
    }
  }

  /**
   * Check Redis connectivity and measure latency.
   *
   * The injected cache manager (CACHE_MANAGER) is backed by a Redis store
   * (cache-manager-redis-yet) when REDIS_URL/REDIS_HOST is configured, falling
   * back to an in-memory store in development. Since the cache-manager API has
   * no `ping`, we perform a real set+get round-trip to prove connectivity.
   * Timeouts/exceptions are treated as degraded rather than a hard failure.
   */
  private async checkRedis(): Promise<ComponentHealth> {
    const startTime = Date.now();

    try {
      const key = 'flowforge:health:probe';
      const value = `ok-${Date.now()}`;

      await this.cache.set(key, value, 5000);
      const readBack = await this.cache.get<string>(key);

      const latency = Date.now() - startTime;

      if (readBack !== value) {
        return {
          status: 'degraded',
          latency,
          error: 'Redis round-trip failed: value mismatch',
          metadata: {
            configured: true,
          },
        };
      }

      if (latency > 100) {
        this.logger.warn(`Redis latency is high: ${latency}ms`);
        return {
          status: 'degraded',
          latency,
          metadata: {
            configured: true,
            warning: 'High latency',
          },
        };
      }

      return {
        status: 'up',
        latency,
        metadata: {
          configured: true,
          message: 'Redis round-trip check passed',
        },
      };
    } catch (error) {
      this.logger.error('Redis health check failed', error);

      return {
        status: 'degraded',
        error: error instanceof Error ? error.message : 'Redis connection failed',
      };
    }
  }

  /**
   * Check encryption key validity.
   */
  private async checkEncryptionKey(): Promise<ComponentHealth> {
    try {
      const key = this.config.get('ENCRYPTION_KEY');
      if (!key) {
        return {
          status: 'down',
          error: 'Encryption key not configured',
        };
      }

      // Validate key format (should be base64 and appropriate length)
      if (key.length < 32) {
        return {
          status: 'down',
          error: 'Encryption key too short',
        };
      }

      return {
        status: 'up',
      };
    } catch (error) {
      this.logger.error('Encryption key health check failed', error);

      return {
        status: 'down',
        error: error instanceof Error ? error.message : 'Encryption key check failed',
      };
    }
  }

  /**
   * Check Temporal workflow server connectivity.
   *
   * Establishes a real gRPC Connection (mirroring the WorkflowsService pattern)
   * and calls the standard gRPC health check. The connection is closed after
   * the probe. Unavailability is treated as degraded rather than a hard failure.
   */
  private async checkTemporal(): Promise<ComponentHealth> {
    const startTime = Date.now();

    try {
      const address = this.config.get('TEMPORAL_ADDRESS');
      const namespace = this.config.get('TEMPORAL_NAMESPACE') || 'default';
      const taskQueue = this.config.get('TEMPORAL_TASK_QUEUE') || 'flowforge-workflows';

      if (!address) {
        return {
          status: 'down',
          error: 'Temporal address not configured',
        };
      }

      const apiKey = this.config.get('TEMPORAL_API_KEY');
      const cert = this.config.get('TEMPORAL_CERT');
      const key = this.config.get('TEMPORAL_KEY');

      const connection = await Promise.race([
        Connection.connect({
          address,
          apiKey,
          tls: cert
            ? {
                clientCertPair: {
                  crt: Buffer.from(cert, 'base64'),
                  key: Buffer.from(key!, 'base64'),
                },
              }
            : apiKey
              ? true
              : undefined,
        }),
        new Promise<never>((_, reject) =>
          setTimeout(() => reject(new Error('Temporal connection timed out')), 5000),
        ),
      ]);

      try {
        const health = await Promise.race([
          connection.healthService.check({
            service: 'temporal.api.workflowservice.v1.WorkflowService',
          }),
          new Promise<never>((_, reject) =>
            setTimeout(() => reject(new Error('Temporal health check timed out')), 5000),
          ),
        ]);
        const latency = Date.now() - startTime;

        // ServingStatus.SERVING (1) means the service is healthy
        if (health.status !== 1) {
          return {
            status: 'degraded',
            latency,
            error: `Temporal health check returned status: ${health.status}`,
            metadata: {
              address,
              namespace,
              taskQueue,
            },
          };
        }

        return {
          status: 'up',
          latency,
          metadata: {
            address,
            namespace,
            taskQueue,
            message: 'Temporal health check passed',
          },
        };
      } finally {
        await connection.close();
      }
    } catch (error) {
      this.logger.error('Temporal health check failed', error);

      return {
        status: 'degraded',
        error: error instanceof Error ? error.message : 'Temporal check failed',
      };
    }
  }

  /**
   * Calculate overall system status based on component health.
   *
   * - 'ok': All critical components are up
   * - 'degraded': Some non-critical components are down
   * - 'down': Critical components (database) are down
   */
  private calculateOverallStatus(checks: HealthCheckResult['checks']): 'ok' | 'degraded' | 'down' {
    // Database is critical - if it's down, system is down
    if (checks.database.status === 'down') {
      return 'down';
    }

    // Check if any component is down
    const hasDownComponents = this.hasDownComponents(checks);

    if (hasDownComponents) {
      return 'degraded';
    }

    return 'ok';
  }

  /**
   * Check if any component has 'down' status.
   */
  private hasDownComponents(checks: HealthCheckResult['checks']): boolean {
    if (checks.redis?.status === 'down') return true;
    if (checks.encryption_key?.status === 'down') return true;
    if (checks.temporal?.status === 'down') return true;

    return false;
  }
}
