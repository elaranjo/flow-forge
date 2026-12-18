# Async Jobs – Monitoring & Retry Plan

## Overview

The async jobs system (lead import and upcoming background tasks) now persists job metadata in Prisma (`Job` model). This document defines how we will monitor, retry, and alert on job executions to ensure reliable processing across tenants.

---

## Job lifecycle

1. **Queued** – Job record created with payload + tenant context.
2. **Running** – Consumer calls `jobsService.markRunning`.
3. **Success / Failed** – Consumer calls `markSuccess` or `markFailed` with result/error metadata.

Job records retain audit data (`progress`, `result`, `error`, timestamps) that can be surfaced via the `jobs` TRPC router and the admin UI.

---

## Monitoring

### Metrics to capture (short term – logs)

- Number of jobs processed per topic / tenant.
- Duration from `createdAt` → `finishedAt`.
- Failure count per topic (log level `error` already in consumer).

### Medium-term (observability integration)

- Emit metrics to a collector (e.g., Prometheus or Axiom):
  - `jobs_processed_total{topic,status}`
  - `jobs_duration_seconds_bucket`
  - `jobs_retries_total`

### Health checks

- Consumer heartbeat: log on start and every N minutes (for now, rely on process manager logs).
- Queue backlog: message broker should expose length; add alert if backlog > threshold.

---

## Retries & DLQ

### Immediate plan

1. **Retries in consumer**:
   - Wrap `handleMessage` with a retry decorator (e.g., 3 attempts, exponential backoff 2s/5s/10s).
   - Only retry on transient errors (network download, parsing). Skip retries for validation errors (e.g., CSV empty) and mark as FAILED immediately.

2. **Dead-letter queue (DLQ)**:
   - Publish failed events to `{topic}.dlq` with metadata:

     ```json
     {
       "originalTopic": "leads.import.requested",
       "jobId": "...",
       "tenantId": "...",
       "error": "...",
       "payload": {...},
       "attempts": 3
     }
     ```

   - Expose an admin-only command to requeue DLQ messages after manual inspection.

3. **Job-level retry**:
   - Add mutation `jobs.retry` (protected) that:
     - Validates tenant ownership.
     - Creates a new job record referencing previous job (`parentJobId`).
     - Republishes event to primary topic.

---

## Alerting

### Notifications inside Flowforge

- When `jobsService.markFailed` is called:
  - Create a notification (via `NotificationsService`) for users with proper permissions in the tenant.
  - Include job type, error summary, and CTA to retry.

### External alerts (future)

- Hook into on-call channel (PagerDuty, Slack, email) when:
  - DLQ size > threshold.
  - Consecutive failures for the same tenant/topic within a window.

---

## UI/UX

1. **Dashboard widget**:
   - List last N jobs with status badges.
   - Filters for type/status.
   - Actions: download result/CSV, retry failed job.

2. **Lead import modal**:
   - After submitting import, show job ID + link to status page.
   - Poll `jobs.get` until status is SUCCESS/FAILED.

---

## Implementation checklist

1. **Retries**
   - [ ] Add retry wrapper to consumers (configurable attempts/backoff).
   - [ ] Introduce DLQ topic and publisher when retries exhausted.

2. **Job API enhancements**
   - [ ] Mutation `jobs.retry`.
   - [ ] Include `attempts`/`parentJobId` columns in Prisma model (optional but recommended).

3. **Notifications**
   - [ ] Call `NotificationsService.createNotification` inside `markFailed`.
   - [ ] Template message: “Falha na importação de leads – {error snippet}”.

4. **Monitoring hooks**
   - [ ] Add structured logs (`Logger.log(JSON.stringify({...}))`).
   - [ ] Expose `/health/queues` endpoint (or reuse existing health check) to report consumer/queue stats.

5. **Docs**
   - [x] Define plan (this document).
   - [x] Add README section on operational runbook (how to retry, how to inspect DLQ).

---

## Future considerations

- Support multi-region consumers and per-tenant rate limiting.
- Add `progress` updates mid-job (e.g., every 50 records) for long-running imports.
- Persist DLQ entries in DB for easier auditing.
