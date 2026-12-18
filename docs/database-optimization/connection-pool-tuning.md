# Database Connection Pool Tuning

## Overview

Connection pooling is critical for database performance in production environments. This guide explains how to configure and monitor PostgreSQL connection pools in FlowForge using Prisma.

## Why Connection Pooling Matters

### Without Connection Pool
- Each request creates a new database connection
- Connection establishment takes 20-50ms
- Maximum concurrent connections limited by PostgreSQL (default: 100)
- Connection exhaustion under load → request failures

### With Connection Pool
- Connections are reused across requests
- Near-zero connection overhead for pooled connections
- Configurable pool size to match workload
- Graceful degradation under load (queue requests)

**Performance Impact**: Connection pooling reduces database connection latency from 20-50ms to <1ms.

---

## Current Configuration

Prisma uses sensible defaults:

```prisma
// apps/api/prisma/schema.prisma
datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")
}
```

**Default Pool Settings** (from Prisma):
- `connection_limit`: 10
- `pool_timeout`: 10 seconds
- `connect_timeout`: 5 seconds

**For production**: These defaults are too conservative and should be tuned.

---

## Recommended Configuration

### Environment-Based Configuration

Add connection pool parameters to `DATABASE_URL`:

**Development** (`.env`):
```bash
DATABASE_URL="postgresql://postgres:postgres@localhost:5432/flowforge?connection_limit=20&pool_timeout=10&connect_timeout=10"
```

**Staging** (`.env.staging`):
```bash
DATABASE_URL="postgresql://user:pass@staging-db:5432/flowforge?connection_limit=30&pool_timeout=15&connect_timeout=10"
```

**Production** (`.env.production`):
```bash
DATABASE_URL="postgresql://user:pass@prod-db:5432/flowforge?connection_limit=50&pool_timeout=20&connect_timeout=10"
```

### Parameter Explanation

#### `connection_limit` (Pool Size)

Number of connections in the pool.

**Formula**:
```
connection_limit = (Number of API instances × Avg concurrent requests) + Buffer

Example:
- 3 API instances
- 10 avg concurrent requests per instance
- 20% buffer
connection_limit = (3 × 10) × 1.2 = 36 → Round to 40-50
```

**Constraints**:
- Must be < PostgreSQL `max_connections` (default: 100)
- Leave headroom for admin connections, pg_dump, monitoring
- Each Prisma Client instance creates its own pool

**Environment-Specific**:
- **Development**: 10-20 (single instance, low concurrency)
- **Staging**: 20-30 (1-2 instances, moderate load)
- **Production**: 40-100 (multiple instances, high concurrency)

#### `pool_timeout`

Max time to wait for a connection from the pool before throwing an error.

**Recommended Values**:
- **Development**: 10 seconds
- **Production**: 15-20 seconds

**Too Low**: Requests fail unnecessarily under temporary load spikes
**Too High**: Slow requests block the application

#### `connect_timeout`

Max time to wait when establishing a new database connection.

**Recommended**: 5-10 seconds

**Use Case**: Detects database unavailability quickly (network issues, database down)

---

## PostgreSQL Max Connections

Configure PostgreSQL to support your connection pool:

```sql
-- Check current max_connections
SHOW max_connections;  -- Default: 100

-- Increase max_connections (requires restart)
ALTER SYSTEM SET max_connections = 200;

-- Reload configuration
SELECT pg_reload_conf();
```

### Connection Budget Example

For 3 API instances with `connection_limit=50`:

| Consumer       | Connections | Notes                        |
|----------------|-------------|------------------------------|
| API Instance 1 | 50          | Prisma pool                  |
| API Instance 2 | 50          | Prisma pool                  |
| API Instance 3 | 50          | Prisma pool                  |
| Admin          | 5           | psql, migrations             |
| Monitoring     | 5           | pg_stat_activity queries     |
| Backup         | 5           | pg_dump                      |
| **Total**      | **165**     | Need `max_connections > 165` |

**Recommendation**: Set `max_connections = 200` (includes 20% buffer).

---

## Connection Pool Monitoring

### 1. Prisma Metrics

Track pool usage with custom metrics:

```typescript
// apps/api/src/metrics/database-metrics.ts
import { getMeter } from './metrics';

const meter = getMeter('flowforge-database', '1.0.0');

export const databasePoolSize = meter.createUpDownCounter('database_pool_size', {
  description: 'Number of active database connections',
  unit: '1',
});

export const databasePoolWaitTime = meter.createHistogram('database_pool_wait_time_seconds', {
  description: 'Time waiting for a database connection from pool',
  unit: 's',
});

// Track pool events
prisma.$on('query', (e: any) => {
  databasePoolWaitTime.record(e.duration / 1000, {
    query_type: 'query',
  });
});
```

### 2. PostgreSQL Monitoring

Query active connections:

```sql
-- Current connection count
SELECT count(*) FROM pg_stat_activity;

-- Connections by state
SELECT state, count(*)
FROM pg_stat_activity
GROUP BY state;

-- Connections by application
SELECT application_name, count(*)
FROM pg_stat_activity
GROUP BY application_name;

-- Long-running connections
SELECT pid, usename, application_name, state, now() - query_start AS duration, query
FROM pg_stat_activity
WHERE state != 'idle'
  AND now() - query_start > interval '30 seconds'
ORDER BY duration DESC;
```

### 3. Grafana Dashboard Queries

**Connection Count**:
```promql
# Total active connections
flowforge_api_database_pool_size

# Connection utilization
flowforge_api_database_pool_size / 50 * 100  # % of pool used
```

**Pool Wait Time**:
```promql
# p95 pool wait time
histogram_quantile(0.95, rate(flowforge_api_database_pool_wait_time_seconds_bucket[5m]))

# Alert if p95 > 1 second (pool exhaustion)
```

**Connection Errors**:
```promql
# Rate of pool timeout errors
rate(flowforge_api_database_errors_total{error_type="pool_timeout"}[5m])
```

---

## Connection Pool Sizing Strategy

### Step 1: Baseline Measurement

Start conservative and measure:

```bash
# Development
connection_limit=20

# Production (initial)
connection_limit=40
```

### Step 2: Load Testing

Run load tests with k6:

```javascript
// load-tests/database-pool.test.js
export const options = {
  stages: [
    { duration: '2m', target: 50 },   // Ramp to 50 concurrent users
    { duration: '5m', target: 50 },   // Steady state
    { duration: '2m', target: 100 },  // Spike to 100
    { duration: '5m', target: 100 },
  ],
  thresholds: {
    http_req_failed: ['rate<0.01'],  // <1% errors
  },
};
```

Monitor during load test:
- Connection pool utilization (should be <80%)
- Pool wait time (should be <100ms p95)
- Error rate (should be <1%)

### Step 3: Adjust Based on Metrics

#### Pool Exhaustion Symptoms
- High pool wait time (>1s p95)
- Increasing error rate
- Requests timing out

**Solution**: Increase `connection_limit`

#### Underutilized Pool
- Pool usage consistently <30%
- No pool wait time
- Low concurrent request volume

**Solution**: Decrease `connection_limit` (saves PostgreSQL resources)

### Step 4: Production Tuning

Monitor for 1 week, then adjust:

| Metric                  | Current | Target  | Action                 |
|-------------------------|---------|---------|------------------------|
| Pool utilization        | 85%     | 60-70%  | Increase limit by 20%  |
| p95 pool wait time      | 500ms   | <100ms  | Increase limit         |
| Connection errors       | 0.5%    | <0.1%   | Increase pool_timeout  |
| DB max_connections used | 120/200 | <80%    | OK                     |

---

## Best Practices

### 1. One Prisma Client Instance per Application

```typescript
// ❌ Don't create multiple Prisma instances
const prisma1 = new PrismaClient();
const prisma2 = new PrismaClient();  // Creates second pool!

// ✅ Use singleton pattern
// apps/api/src/prisma/prisma.service.ts
@Global()
@Injectable()
export class PrismaService extends PrismaClient {
  // Single instance injected everywhere
}
```

### 2. Connection Limits in Serverless

Serverless functions (Lambda, Cloud Functions) need special handling:

```typescript
// Use connection pooler like PgBouncer
DATABASE_URL="postgresql://user:pass@pgbouncer:6432/flowforge?connection_limit=5"

// Or use Prisma Data Proxy for serverless
// https://www.prisma.io/docs/data-platform/data-proxy
```

### 3. Close Connections Gracefully

```typescript
// apps/api/src/main.ts
async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  // Graceful shutdown
  app.enableShutdownHooks();

  await app.listen(3000);
}

// apps/api/src/prisma/prisma.service.ts
@Injectable()
export class PrismaService extends PrismaClient implements OnModuleDestroy {
  async onModuleDestroy() {
    await this.$disconnect();
  }
}
```

### 4. Monitor Connection Leaks

```sql
-- Find idle connections (potential leaks)
SELECT pid, usename, application_name, state, now() - state_change AS idle_duration
FROM pg_stat_activity
WHERE state = 'idle'
  AND now() - state_change > interval '10 minutes'
ORDER BY idle_duration DESC;

-- Kill idle connections older than 30 minutes
SELECT pg_terminate_backend(pid)
FROM pg_stat_activity
WHERE state = 'idle'
  AND now() - state_change > interval '30 minutes';
```

---

## Troubleshooting

### Problem: "Timed out fetching a new connection from the connection pool"

**Cause**: Pool exhausted, all connections in use.

**Solutions**:
1. Increase `connection_limit`
2. Increase `pool_timeout` (temporary)
3. Investigate slow queries blocking connections
4. Check for connection leaks (missing `$disconnect()`)

### Problem: "Too many connections for role"

**Cause**: Hit PostgreSQL `max_connections` limit.

**Solutions**:
1. Reduce `connection_limit` per instance
2. Increase `max_connections` in PostgreSQL
3. Use PgBouncer as connection pooler

### Problem: "Connection refused" or "ECONNREFUSED"

**Cause**: Can't connect to PostgreSQL.

**Solutions**:
1. Check PostgreSQL is running: `systemctl status postgresql`
2. Verify network connectivity: `telnet db-host 5432`
3. Check firewall rules
4. Verify connection string

### Problem: High pool wait time

**Cause**: Slow queries holding connections too long.

**Solutions**:
1. Identify slow queries: `EXPLAIN ANALYZE`
2. Add missing indexes (see query-analysis.md)
3. Optimize N+1 queries (see n-plus-one-prevention.md)
4. Consider read replicas for heavy read workloads

---

## Connection Pooler (PgBouncer)

For high-scale deployments, use PgBouncer:

### Docker Compose Example

```yaml
# infra/docker-compose.yml
services:
  pgbouncer:
    image: pgbouncer/pgbouncer:latest
    environment:
      - DATABASES_HOST=postgres
      - DATABASES_PORT=5432
      - DATABASES_USER=postgres
      - DATABASES_PASSWORD=postgres
      - DATABASES_DBNAME=flowforge
      - POOL_MODE=transaction  # session | transaction | statement
      - MAX_CLIENT_CONN=1000
      - DEFAULT_POOL_SIZE=50
    ports:
      - "6432:6432"
```

### Application Configuration

```bash
# Point to PgBouncer instead of PostgreSQL directly
DATABASE_URL="postgresql://postgres:postgres@localhost:6432/flowforge?connection_limit=5"

# Lower connection_limit since PgBouncer handles pooling
```

**Benefits**:
- Supports 1000s of client connections with 10s of database connections
- Connection pooling across multiple application instances
- Reduced connection overhead

---

## Production Checklist

- [ ] Set appropriate `connection_limit` for environment
- [ ] Configure `pool_timeout` and `connect_timeout`
- [ ] Increase PostgreSQL `max_connections` to support all pools
- [ ] Set up connection pool monitoring (Grafana dashboard)
- [ ] Configure alerts for pool exhaustion (>80% utilization)
- [ ] Test graceful degradation under load (load tests)
- [ ] Document connection budget (API instances × pool size)
- [ ] Plan for scaling (when to add instances vs increase pool)
- [ ] Consider PgBouncer for high-scale deployments

---

## References

- [Prisma Connection Management](https://www.prisma.io/docs/concepts/components/prisma-client/working-with-prismaclient/connection-management)
- [PostgreSQL Connection Pooling](https://www.postgresql.org/docs/current/runtime-config-connection.html)
- [PgBouncer Documentation](https://www.pgbouncer.org/)
- [Node.js Connection Pool Best Practices](https://github.com/sidorares/node-postgres-pool)

---

## Summary

**Key Takeaways**:

1. **Development**: `connection_limit=20` is sufficient
2. **Production**: Start with `connection_limit=50`, adjust based on load
3. **Monitor**: Track pool utilization, wait time, and errors
4. **PostgreSQL**: Set `max_connections` to 2x total pool size across all instances
5. **Scale**: Add application instances before increasing pool size
6. **High-Scale**: Use PgBouncer for 100+ concurrent connections

Proper connection pool configuration ensures your database can handle production load without connection exhaustion or wasted resources.
