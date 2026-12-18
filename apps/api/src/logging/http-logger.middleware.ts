import { Injectable, NestMiddleware } from '@nestjs/common';
import { Request, Response, NextFunction } from 'express';
import { logHttpRequest } from './winston-logger';

/**
 * HTTP Logger Middleware
 *
 * Logs all HTTP requests with:
 * - Method and URL
 * - Status code
 * - Response time
 * - Trace context (automatic via winston format)
 * - User agent and IP
 */
@Injectable()
export class HttpLoggerMiddleware implements NestMiddleware {
  use(req: Request, res: Response, next: NextFunction): void {
    const startTime = Date.now();
    const { method, originalUrl, ip } = req;
    const userAgent = req.get('user-agent') || '';

    // Log when response finishes
    res.on('finish', () => {
      const { statusCode } = res;
      const duration = Date.now() - startTime;

      // Skip health check endpoints to reduce noise
      if (originalUrl.includes('/health')) {
        return;
      }

      logHttpRequest(method, originalUrl, statusCode, duration, {
        ip,
        userAgent,
      });
    });

    next();
  }
}
