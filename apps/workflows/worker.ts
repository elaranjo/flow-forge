import { Worker, NativeConnection } from '@temporalio/worker';
import * as http from 'http';
import * as activities from './activities';

// Environment required by activities that call the API:
//   API_URL            - base URL of the FlowForge API (e.g. http://localhost:3006)
//   WORKFLOWS_API_JWT  - tenant JWT (sub = user id) used to authenticate email/notification calls
if (!process.env.API_URL) {
  console.warn('[Workflows] API_URL not set; activities that call the API (e.g. sendEmail) will fail.');
}
if (!process.env.WORKFLOWS_API_JWT) {
  console.warn('[Workflows] WORKFLOWS_API_JWT not set; API activities cannot authenticate.');
}

const port = process.env.PORT || '3009';
let worker: Worker | null = null;
let connection: NativeConnection | null = null;
let stopping = false;
let outboxPoller: ReturnType<typeof setInterval> | null = null;
let outboxPollRunning = false;
let outboxDispatchTotal = 0;
let outboxDispatchErrors = 0;
let outboxDispatchDurationSeconds = 0;

function renderPrometheusMetrics(): string {
  const ready = !stopping && worker?.getState() === 'RUNNING' ? 1 : 0;
  const dispatchSuccesses = outboxDispatchTotal - outboxDispatchErrors;

  return [
    '# HELP flowforge_temporal_worker_ready Whether the Temporal worker is running and accepting work.',
    '# TYPE flowforge_temporal_worker_ready gauge',
    `flowforge_temporal_worker_ready ${ready}`,
    '# HELP flowforge_temporal_worker_uptime_seconds Time since the worker process started.',
    '# TYPE flowforge_temporal_worker_uptime_seconds gauge',
    `flowforge_temporal_worker_uptime_seconds ${Math.floor(process.uptime())}`,
    '# HELP flowforge_temporal_worker_outbox_dispatch_total Outbox dispatch polls completed by result.',
    '# TYPE flowforge_temporal_worker_outbox_dispatch_total counter',
    `flowforge_temporal_worker_outbox_dispatch_total{result="success"} ${dispatchSuccesses}`,
    `flowforge_temporal_worker_outbox_dispatch_total{result="error"} ${outboxDispatchErrors}`,
    '# HELP flowforge_temporal_worker_outbox_dispatch_duration_seconds Duration of completed outbox dispatch polls.',
    '# TYPE flowforge_temporal_worker_outbox_dispatch_duration_seconds summary',
    `flowforge_temporal_worker_outbox_dispatch_duration_seconds_sum ${outboxDispatchDurationSeconds.toFixed(3)}`,
    '# HELP flowforge_temporal_worker_outbox_dispatch_duration_seconds_count Number of completed outbox dispatch polls.',
    `flowforge_temporal_worker_outbox_dispatch_duration_seconds_count ${outboxDispatchTotal}`,
    '',
  ].join('\n');
}

const server = http.createServer((req, res) => {
  if (req.url === '/metrics') {
    res.writeHead(200, { 'Content-Type': 'text/plain; version=0.0.4; charset=utf-8' });
    res.end(renderPrometheusMetrics());
    return;
  }
  if (req.url !== '/ready' && req.url !== '/health') {
    res.writeHead(404);
    res.end();
    return;
  }
  const healthy = !stopping && worker?.getState() === 'RUNNING';
  res.writeHead(healthy ? 200 : 503, { 'Content-Type': 'text/plain; charset=utf-8' });
  res.end(healthy ? 'ready' : 'unavailable');
});

server.listen(Number(port), '0.0.0.0', () => {
  console.log(`[HealthCheck] Listening on port ${port}`);
});

function closeHealthServer(): Promise<void> {
  if (!server.listening) return Promise.resolve();
  return new Promise((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve());
  });
}

async function pollTemporalOutbox(): Promise<void> {
  if (outboxPollRunning || stopping || !process.env.API_URL || !process.env.TEMPORAL_OUTBOX_TOKEN) return;
  outboxPollRunning = true;
  const startedAt = Date.now();
  try {
    const response = await fetch(`${process.env.API_URL.replace(/\/+$/, '')}/api/internal/temporal-outbox/dispatch`, {
      method: 'POST',
      headers: { 'x-temporal-outbox-token': process.env.TEMPORAL_OUTBOX_TOKEN },
      signal: AbortSignal.timeout(15_000),
    });
    outboxDispatchTotal += 1;
    if (!response.ok) {
      outboxDispatchErrors += 1;
      console.warn(`[TemporalOutbox] Dispatch request returned HTTP ${response.status}`);
    }
  } catch (error) {
    outboxDispatchTotal += 1;
    outboxDispatchErrors += 1;
    console.warn('[TemporalOutbox] Dispatch request failed; the next poll will retry.', error instanceof Error ? error.name : 'UnknownError');
  } finally {
    outboxDispatchDurationSeconds += (Date.now() - startedAt) / 1000;
    outboxPollRunning = false;
  }
}

async function run() {
  if (Boolean(process.env.TEMPORAL_CERT) !== Boolean(process.env.TEMPORAL_KEY)) {
    throw new Error('Temporal client certificate and key must be configured together.');
  }
  if (process.env.NODE_ENV === 'production' && (
    !process.env.TEMPORAL_ADDRESS || !process.env.TEMPORAL_NAMESPACE || !process.env.TEMPORAL_TASK_QUEUE ||
    (!process.env.TEMPORAL_API_KEY && !(process.env.TEMPORAL_CERT && process.env.TEMPORAL_KEY)) ||
    !process.env.API_URL || !process.env.TEMPORAL_OUTBOX_TOKEN
  )) {
    throw new Error('Production Temporal address, namespace, task queue and TLS credentials are required.');
  }
  console.log('[Temporal] Connecting to', process.env.TEMPORAL_ADDRESS || 'localhost:7233');

  connection = await NativeConnection.connect({
    address: process.env.TEMPORAL_ADDRESS || 'localhost:7233',
    apiKey: process.env.TEMPORAL_API_KEY,
    tls: process.env.TEMPORAL_CERT
      ? {
        clientCertPair: {
          crt: Buffer.from(process.env.TEMPORAL_CERT, 'base64'),
          key: Buffer.from(process.env.TEMPORAL_KEY!, 'base64'),
        },
      }
      : process.env.TEMPORAL_API_KEY
        ? true
        : undefined,
  });

  try {
    if (stopping) return;
    worker = await Worker.create({
      workflowsPath: require.resolve('./workflows/index'),
      activities,
      taskQueue: process.env.TEMPORAL_TASK_QUEUE || 'flowforge-workflows',
      connection,
      namespace: process.env.TEMPORAL_NAMESPACE || 'default',
      shutdownGraceTime: '15s',
      shutdownForceTime: '25s',
    });

    if (stopping) return;
    console.info('[Temporal] Worker started on task queue', process.env.TEMPORAL_TASK_QUEUE || 'flowforge-workflows');
    void pollTemporalOutbox();
    outboxPoller = setInterval(() => void pollTemporalOutbox(), 30_000);
    await worker.run();
  } finally {
    stopping = true;
    if (outboxPoller) clearInterval(outboxPoller);
    await connection?.close();
    await closeHealthServer();
  }
}

for (const signal of ['SIGTERM', 'SIGINT'] as const) {
  process.on(signal, () => {
    if (stopping) return;
    stopping = true;
    worker?.shutdown();
    if (!worker) {
      void closeHealthServer();
    }
  });
}

run().catch((err) => {
  console.error('[Temporal] Worker failed to start:', err);
  stopping = true;
  process.exitCode = 1;
  void closeHealthServer();
});
