import { Controller, Get, HttpStatus, Res } from '@nestjs/common';
import { Response } from 'express';
import { HealthService } from './health.service';

/**
 * Health Check Controller
 *
 * Provides HTTP endpoints for health monitoring:
 * - GET /health - Comprehensive health check with all dependencies
 * - GET /health/live - Liveness probe (is the app running?)
 * - GET /health/ready - Readiness probe (is the app ready for traffic?)
 *
 * Used by:
 * - Load balancers
 * - Kubernetes probes (livenessProbe, readinessProbe)
 * - Monitoring systems (Datadog, New Relic, etc.)
 */
@Controller('health')
export class HealthController {
  constructor(private readonly healthService: HealthService) {}

  /**
   * Comprehensive health check endpoint.
   *
   * Returns detailed status of all system components and sets
   * appropriate HTTP status code based on overall health.
   *
   * Status Codes:
   * - 200: System is healthy (status: 'ok')
   * - 503: System is degraded or down
   */
  @Get()
  async check(@Res() res: Response) {
    const health = await this.healthService.check();

    // Set HTTP status based on health
    const statusCode = health.status === 'ok' ? HttpStatus.OK : HttpStatus.SERVICE_UNAVAILABLE;

    return res.status(statusCode).json(health);
  }

  /**
   * Liveness probe endpoint for Kubernetes.
   *
   * Checks if the application process is alive and can handle requests.
   * This is a lightweight check that doesn't depend on external services.
   *
   * Kubernetes uses this to know when to restart a container.
   * If this fails, Kubernetes will kill and restart the pod.
   *
   * Status Codes:
   * - 200: Application is alive
   * - 503: Application is not responsive (should rarely happen)
   *
   * Example Kubernetes config:
   * ```yaml
   * livenessProbe:
   *   httpGet:
   *     path: /health/live
   *     port: 3000
   *   initialDelaySeconds: 30
   *   periodSeconds: 10
   *   timeoutSeconds: 5
   *   failureThreshold: 3
   * ```
   */
  @Get('live')
  async liveness(@Res() res: Response) {
    const isLive = await this.healthService.isLive();

    const statusCode = isLive ? HttpStatus.OK : HttpStatus.SERVICE_UNAVAILABLE;

    return res.status(statusCode).json({
      status: isLive ? 'alive' : 'dead',
      timestamp: new Date().toISOString(),
    });
  }

  /**
   * Readiness probe endpoint for Kubernetes.
   *
   * Checks if the application is ready to serve traffic.
   * Verifies that critical dependencies (database) are available.
   *
   * Kubernetes uses this to know when to send traffic to a pod.
   * If this fails, Kubernetes will stop sending traffic but won't restart the pod.
   *
   * Status Codes:
   * - 200: Application is ready to serve traffic
   * - 503: Application is not ready (dependencies unavailable)
   *
   * Example Kubernetes config:
   * ```yaml
   * readinessProbe:
   *   httpGet:
   *     path: /health/ready
   *     port: 3000
   *   initialDelaySeconds: 10
   *   periodSeconds: 5
   *   timeoutSeconds: 3
   *   successThreshold: 1
   *   failureThreshold: 3
   * ```
   */
  @Get('ready')
  async readiness(@Res() res: Response) {
    const readiness = await this.healthService.isReady();

    const statusCode = readiness.ready ? HttpStatus.OK : HttpStatus.SERVICE_UNAVAILABLE;

    return res.status(statusCode).json({
      status: readiness.ready ? 'ready' : 'not_ready',
      timestamp: new Date().toISOString(),
      ...(readiness.reason && { reason: readiness.reason }),
    });
  }
}
