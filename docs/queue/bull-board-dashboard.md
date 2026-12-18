# Bull Board Dashboard

## Overview

Bull Board provides a web-based UI for monitoring and managing BullMQ queues in FlowForge. Access the dashboard to view job statuses, retry failed jobs, and analyze queue performance.

## Access

**URL**: `http://localhost:3006/admin/queues`

**Production**: `https://api.flowforge.com/admin/queues`

**Authentication**: Protected by admin role (TODO: Add authentication middleware)

---

## Dashboard Features

### 1. Queue Overview

**Metrics Displayed**:
- **Waiting**: Jobs queued but not yet started
- **Active**: Jobs currently being processed
- **Completed**: Successfully processed jobs
- **Failed**: Jobs that failed after all retries
- **Delayed**: Jobs scheduled for future execution
- **Paused**: Jobs in a paused queue

**Real-Time Updates**: Dashboard auto-refreshes every 5 seconds

---

### 2. Job List View

**Columns**:
- **Job ID**: Unique job identifier
- **Name**: Job type (e.g., "handleMessage")
- **Data**: Job payload (click to expand)
- **Progress**: Current progress (if reported)
- **Timestamp**: When job was added
- **Duration**: Processing time (for completed jobs)
- **Attempts**: Current attempt / Max attempts

**Actions**:
- **Retry**: Retry a failed job
- **Remove**: Delete a job
- **View Details**: See full job data and stack trace

---

### 3. Job Details Modal

Click any job to view:

**Job Information**:
- Job ID
- Job name
- Priority
- Delay
- Timestamp
- Progress

**Job Data** (JSON):
```json
{
  "tenantId": "tenant-123",
  "conversationId": "conv-456",
  "message": "Hello, I need help",
  "channel": "inbox"
}
```

**Job Options**:
```json
{
  "priority": 5,
  "attempts": 3,
  "backoff": {
    "type": "exponential",
    "delay": 2000
  }
}
```

**Error Stack** (for failed jobs):
```
Error: Processing failed
    at AgentMessageProcessor.process (agent-message.processor.ts:45:15)
    at Worker.callProcessJob (/node_modules/bullmq/dist/cjs/classes/worker.js:387:24)
```

**Logs** (if available):
- Job lifecycle events
- Retry attempts
- Processing duration

---

### 4. Queue Controls

**Available Actions**:

#### Pause Queue
Stops processing new jobs (active jobs continue).

**Use Case**: Deploy new code, maintenance window

**Command**:
```typescript
await queueService.pauseQueue();
```

#### Resume Queue
Resumes processing after pause.

**Command**:
```typescript
await queueService.resumeQueue();
```

#### Empty Queue
Removes all waiting jobs (dangerous!).

**Use Case**: Clear test data, cancel all pending operations

**Warning**: Cannot be undone.

#### Clean Completed
Removes old completed jobs.

**Options**:
- Grace period: 1 hour, 24 hours, 7 days
- Keep count: Keep last N jobs

**Command**:
```typescript
await queueService.cleanCompletedJobs(24 * 60 * 60 * 1000); // 24 hours
```

#### Clean Failed
Removes old failed jobs.

**Use Case**: Clean up test failures, free memory

**Command**:
```typescript
await queueService.cleanFailedJobs(7 * 24 * 60 * 60 * 1000); // 7 days
```

---

## Monitoring Use Cases

### 1. Check Queue Health

**Metrics to Monitor**:
- **Waiting jobs**: Should be <100 under normal load
- **Active jobs**: Should match worker concurrency
- **Failed jobs**: Should be <1% of total
- **Processing rate**: Jobs/second throughput

**Red Flags**:
- Waiting jobs increasing continuously (backlog)
- High failure rate (>5%)
- No active jobs (workers down)
- Very long processing times (slow jobs blocking queue)

---

### 2. Debug Failed Jobs

**Steps**:
1. Navigate to "Failed" tab
2. Click failing job
3. Review error stack trace
4. Check job data for invalid inputs
5. Review logs for context

**Common Failures**:
- Invalid data format
- Missing required fields
- External API timeouts
- Database connection errors
- Unhandled exceptions

**Resolution**:
- Fix code bug → Deploy → Retry failed jobs
- Fix data issue → Update job data → Retry
- Temporary outage → Retry automatically

---

### 3. Retry Failed Jobs

**Bulk Retry**:
1. Go to "Failed" tab
2. Select multiple jobs (checkbox)
3. Click "Retry selected"
4. Jobs move to "Waiting" queue

**Individual Retry**:
1. Click failed job
2. Click "Retry" button
3. Job re-queued with original data

**Retry with Modified Data**:
```typescript
const job = await queueService.getJob('job-123');
if (job) {
  // Modify data
  job.data.channel = 'corrected-channel';
  await job.retry();
}
```

---

### 4. Analyze Performance

**Processing Time Histogram**:
- View distribution of job durations
- Identify slow jobs
- Find performance regressions

**Wait Time Analysis**:
- Time jobs spend waiting before processing
- Indicates worker capacity issues
- High wait time → Add workers or increase concurrency

**Throughput Metrics**:
- Jobs processed per minute
- Peak vs. average throughput
- Capacity planning data

---

## Advanced Features

### 1. Search and Filter

**Filter by Status**:
- Waiting
- Active
- Completed (last 100)
- Failed
- Delayed

**Search by Job ID**:
```
Search: job-123456
```

**Filter by Time Range**:
- Last hour
- Last 24 hours
- Last 7 days
- Custom range

---

### 2. Metrics Export

Bull Board provides metrics endpoint:

**URL**: `http://localhost:3006/admin/queues/api/stats`

**Response**:
```json
{
  "agent-messages": {
    "waiting": 12,
    "active": 3,
    "completed": 1523,
    "failed": 8,
    "delayed": 0,
    "paused": 0
  }
}
```

**Integration**: Poll this endpoint for custom dashboards (Grafana).

---

### 3. Job Priority Visualization

Jobs are color-coded by priority:
- **Red**: URGENT (priority=1)
- **Orange**: HIGH (priority=3)
- **Blue**: NORMAL (priority=5)
- **Gray**: LOW (priority=7)
- **Light Gray**: BACKGROUND (priority=10)

---

## Security Considerations

### 1. Authentication (TODO)

**Current**: Bull Board is publicly accessible at `/admin/queues`

**Required**: Add authentication middleware

```typescript
// app.module.ts
import { BullBoardModule } from '@bull-board/nestjs';

BullBoardModule.forRoot({
  route: '/admin/queues',
  adapter: ExpressAdapter,
  middleware: (req, res, next) => {
    // Check if user has admin role
    if (!req.user || req.user.role !== 'ADMIN') {
      return res.status(403).send('Forbidden');
    }
    next();
  },
}),
```

### 2. Read-Only Mode

For non-admin users, enable read-only mode:

```typescript
BullBoardModule.forRoot({
  route: '/admin/queues',
  adapter: ExpressAdapter,
  allowRetries: req.user.role === 'ADMIN', // Only admins can retry
  allowDeletes: req.user.role === 'ADMIN', // Only admins can delete
}),
```

### 3. Production Access Control

**Recommended**:
- Restrict `/admin/*` routes to VPN or IP whitelist
- Require SSO authentication
- Log all administrative actions (retry, delete, pause)
- Alert on bulk operations (>10 retries)

---

## Troubleshooting

### Problem: Dashboard shows "No queues found"

**Cause**: Queue not registered with Bull Board

**Solution**:
```typescript
BullBoardModule.forFeature({
  name: 'agent-messages', // Must match queue name
  adapter: BullMQAdapter,
}),
```

### Problem: Jobs not appearing in dashboard

**Cause**: Jobs removed due to `removeOnComplete: true`

**Solution**: Set `removeOnComplete: false` for debugging
```typescript
await queueService.queueMessage(data, {
  removeOnComplete: false, // Keep for debugging
});
```

### Problem: Dashboard performance is slow

**Cause**: Too many completed jobs in queue

**Solution**: Clean old jobs regularly
```typescript
// Run daily cleanup job
await queueService.cleanCompletedJobs(24 * 60 * 60 * 1000);
await queueService.cleanFailedJobs(7 * 24 * 60 * 60 * 1000);
```

---

## Best Practices

### 1. Regular Monitoring

**Daily**:
- Check failed job count
- Review failure patterns
- Monitor queue backlog

**Weekly**:
- Analyze processing time trends
- Review retry rates
- Clean old jobs

**Monthly**:
- Capacity planning (avg throughput)
- Performance optimization opportunities
- Alert threshold tuning

### 2. Job Cleanup Schedule

**Completed Jobs**:
```bash
# Keep last 24 hours
0 2 * * * curl -X POST http://localhost:3006/admin/queues/api/clean/completed?age=86400000
```

**Failed Jobs**:
```bash
# Keep last 7 days
0 3 * * 0 curl -X POST http://localhost:3006/admin/queues/api/clean/failed?age=604800000
```

### 3. Alerting

**Prometheus Metrics** (via Bull Board):
```yaml
# Alert: Queue backlog
- alert: HighQueueBacklog
  expr: bullmq_queue_waiting{queue="agent-messages"} > 100
  for: 5m
  annotations:
    summary: "High number of waiting jobs in agent-messages queue"

# Alert: High failure rate
- alert: HighJobFailureRate
  expr: rate(bullmq_queue_failed{queue="agent-messages"}[5m]) > 0.05
  for: 10m
  annotations:
    summary: "Job failure rate > 5%"
```

---

## Screenshots

### Main Dashboard
```
┌─────────────────────────────────────────────────────────┐
│ Bull Board - FlowForge Queues                           │
├─────────────────────────────────────────────────────────┤
│ Queues:                                                  │
│ ┌───────────────────────────────────────────────────┐  │
│ │ agent-messages                                    │  │
│ │ Waiting: 12  Active: 3  Completed: 1523           │  │
│ │ Failed: 8   Delayed: 0  Paused: No                │  │
│ └───────────────────────────────────────────────────┘  │
│                                                          │
│ Job List (Waiting):                                      │
│ ┌────────┬──────────────┬──────────┬──────────────┐    │
│ │ ID     │ Type         │ Priority │ Timestamp    │    │
│ ├────────┼──────────────┼──────────┼──────────────┤    │
│ │ job-01 │ handleMsg    │ 1 (URG)  │ 10:23:45     │    │
│ │ job-02 │ handleMsg    │ 3 (HIGH) │ 10:23:46     │    │
│ │ job-03 │ handleMsg    │ 5 (NORM) │ 10:23:47     │    │
│ └────────┴──────────────┴──────────┴──────────────┘    │
└─────────────────────────────────────────────────────────┘
```

---

## Summary

Bull Board provides essential visibility into background job processing:

1. **Monitor**: Real-time queue metrics and job statuses
2. **Debug**: View failed jobs with full error stack traces
3. **Manage**: Pause/resume queues, retry failed jobs
4. **Optimize**: Analyze performance, identify bottlenecks
5. **Clean**: Remove old jobs to free memory

**Access**: `http://localhost:3006/admin/queues`

**Remember**: Add authentication before deploying to production!
