// Initialize OpenTelemetry tracing and metrics FIRST (before any other imports)
import { initializeTracing } from './tracing';
import { initializeMetrics } from './metrics/metrics';
import { initializeBusinessMetrics } from './metrics/business-metrics';

initializeTracing();
initializeMetrics();
initializeBusinessMetrics();

import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { PrismaService } from './prisma/prisma.service';
import { registerInboxSSE } from './realtime/inbox.sse.controller';
import { eventBus } from './realtime/event-bus';
import { EVENT_BUS_BROKER } from './messaging/messaging.constants';
import { TelegramService } from './modules/telegram/telegram.service';
import { CalendarService } from './modules/calendar/calendar.service';
import { ConfigService } from '@nestjs/config';
import { registerCalendarOAuthRoutes } from './modules/calendar/calendar.oauth.controller';
import express, { json } from 'express'; // Import json
import { logger } from './logging/winston-logger';
import { Counter, Histogram, Registry, collectDefaultMetrics } from 'prom-client';
import { classifyWebhookSource } from './metrics/webhook-http-metrics';

const metricsRegistry = new Registry();

collectDefaultMetrics({
  register: metricsRegistry,
  prefix: 'flowforge_api_',
});

const httpRequestDuration = new Histogram({
  name: 'flowforge_api_http_request_duration_seconds',
  help: 'HTTP request duration in seconds',
  labelNames: ['method', 'route', 'status_code'],
  buckets: [0.005, 0.01, 0.025, 0.05, 0.1, 0.3, 0.5, 1, 2, 5, 10],
  registers: [metricsRegistry],
});

const httpRequestsTotal = new Counter({
  name: 'flowforge_api_http_requests_total',
  help: 'Total number of HTTP requests',
  labelNames: ['method', 'route', 'status_code'],
  registers: [metricsRegistry],
});

const webhookHttpRequestsTotal = new Counter({
  name: 'flowforge_api_webhook_http_requests_total',
  help: 'Webhook HTTP requests grouped by provider and response class.',
  labelNames: ['source', 'status_class'],
  registers: [metricsRegistry],
});

const webhookHttpRequestDuration = new Histogram({
  name: 'flowforge_api_webhook_http_request_duration_seconds',
  help: 'Webhook HTTP request duration in seconds, grouped by provider and response class.',
  labelNames: ['source', 'status_class'],
  buckets: [0.01, 0.05, 0.1, 0.3, 0.5, 1, 2, 5, 10, 30],
  registers: [metricsRegistry],
});

function getRouteLabel(req: any): string {
  if (req.route?.path) {
    const basePath = req.baseUrl || '';
    return `${basePath}${req.route.path}`;
  }
  if (req.path === '/health' || req.path === '/metrics') return req.path;
  return 'unmatched';
}

async function bootstrap() {
  if (process.env.NODE_ENV === 'production' && !process.env.JWT_SECRET) {
    throw new Error('JWT_SECRET is required in production');
  }

  const app = await NestFactory.create(AppModule, { rawBody: true }); // Enable rawBody for NestJS

  // Enable JSON body parsing for all routes (except those with raw body)
  app.use(json());

  // Twilio webhooks are sent as application/x-www-form-urlencoded.
  // Enable urlencoded parsing globally so @Body() receives parsed fields.
  app.use(express.urlencoded({ extended: false }));
  const telegramService = app.get(TelegramService);
  const calendarService = app.get(CalendarService);
  const configService = app.get(ConfigService);
  const configuredOrigins = [
    process.env.APP_URL,
    process.env.NEXT_PUBLIC_APP_URL,
    process.env.NEXTAUTH_URL,
    process.env.WEB_URL,
  ].filter((origin): origin is string => typeof origin === 'string' && origin.length > 0);

  // Enable CORS
  app.enableCors({
    origin: (origin: string | undefined, callback: (err: Error | null, allow?: boolean) => void) => {
      // Allow non-browser requests (no Origin header)
      if (!origin) {
        return callback(null, true);
      }

      const allowedOrigins = [
        'http://localhost:3000',
        'http://localhost:3007',
        'http://127.0.0.1:3000',
        'http://127.0.0.1:3007',
        ...configuredOrigins,
      ];

      const isNgrok = /^https:\/\/[a-z0-9-]+\.ngrok-free\.app$/i.test(origin);
      const isCloudRunWeb = /^https:\/\/flowforge-web(?:-[a-z0-9-]+)?\.[a-z0-9-]+\.run\.app$/i.test(origin);
      const isAllowed = allowedOrigins.includes(origin) || isNgrok || isCloudRunWeb;

      return callback(null, isAllowed);
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
    // Let CORS reflect request headers for preflight (e.g. sec-ch-ua-*)
  });

  const httpAdapter = app.getHttpAdapter();
  const instance: any = httpAdapter.getInstance();

  instance.use((req: any, res: any, next: any) => {
    const startedAt = process.hrtime.bigint();

    res.on('finish', () => {
      const elapsed = process.hrtime.bigint() - startedAt;
      const durationSeconds = Number(elapsed) / 1_000_000_000;
      const route = getRouteLabel(req);
      const statusCode = String(res.statusCode);

      httpRequestsTotal.inc({
        method: req.method,
        route,
        status_code: statusCode,
      });

      httpRequestDuration.observe(
        {
          method: req.method,
          route,
          status_code: statusCode,
        },
        durationSeconds,
      );

      const webhookSource = classifyWebhookSource(req.path || '');
      if (webhookSource) {
        const statusClass = `${Math.floor(res.statusCode / 100)}xx`;
        webhookHttpRequestsTotal.inc({ source: webhookSource, status_class: statusClass });
        webhookHttpRequestDuration.observe(
          { source: webhookSource, status_class: statusClass },
          durationSeconds,
        );
      }
    });

    next();
  });

  instance.get('/health', (req: any, res: any) => {
    return res.status(200).send({ status: 'ok' });
  });

  instance.get('/metrics', async (_req: any, res: any) => {
    res.setHeader('Content-Type', metricsRegistry.contentType);
    return res.status(200).send(await metricsRegistry.metrics());
  });

  const prisma = app.get(PrismaService);

  registerCalendarOAuthRoutes(instance, calendarService, configService);

  // Configure the realtime event bus with the DI-provided pub/sub broker so
  // SSE events propagate across multiple API instances when Redis is enabled.
  const eventBusBroker = app.get(EVENT_BUS_BROKER);
  eventBus.setBroker(eventBusBroker);

  // Register Inbox SSE endpoint using the same underlying HTTP adapter instance.
  registerInboxSSE(instance, prisma);

  await app.listen(process.env.PORT || 3006, process.env.HOST || '0.0.0.0');

  void telegramService.synchronizeActiveWebhooks().catch((error: unknown) => {
    logger.error('Failed to synchronize Telegram webhooks after startup', { error: error instanceof Error ? error.message : String(error) });
  });
}

bootstrap();
