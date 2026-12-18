# Load Testing Guide

## Overview

This directory contains k6 load testing scripts for FlowForge API endpoints. Use these tests to establish performance baselines and identify bottlenecks.

---

## Installation

### macOS

```bash
brew install k6
```

### Linux

```bash
sudo gpg -k
sudo gpg --no-default-keyring --keyring /usr/share/keyrings/k6-archive-keyring.gpg --keyserver hkp://keyserver.ubuntu.com:80 --recv-keys C5AD17C747E3415A3642D57D77C6C491D6AC1D69
echo "deb [signed-by=/usr/share/keyrings/k6-archive-keyring.gpg] https://dl.k6.io/deb stable main" | sudo tee /etc/apt/sources.list.d/k6.list
sudo apt-get update
sudo apt-get install k6
```

### Windows

```powershell
choco install k6
```

### Docker

```bash
docker pull grafana/k6:latest
```

---

## Test Scripts

### 1. `agent-message.test.js`

**Purpose**: Tests background job queue performance for agent message processing.

**What it tests**:
- Message queuing throughput
- Job creation latency
- Queue endpoint reliability
- Error rate under load

**Load profile**:
- Ramp up: 2 min to 50 users
- Steady: 5 min at 50 users
- Peak: 2 min ramp to 100 users
- Sustain: 5 min at 100 users
- Ramp down: 2 min to 0 users

**Success criteria**:
- 95% of requests < 2s
- Error rate < 1%
- Messages processed successfully

**Run**:
```bash
k6 run load-tests/agent-message.test.js
```

---

### 2. `database-queries.test.js`

**Purpose**: Tests database query performance with caching.

**What it tests**:
- Agent list query performance
- Agent detail retrieval
- Execution history queries
- Message search performance
- Cache hit rate

**Load profile**:
- Ramp up: 1 min to 20 users
- Steady: 3 min at 20 users
- Spike: 1 min to 50 users
- Sustain spike: 3 min at 50 users
- Ramp down: 1 min to 0 users

**Query distribution**:
- 40% List agents
- 30% Get agent details
- 20% Get executions
- 10% Search messages

**Success criteria**:
- 95% of queries < 500ms
- Error rate < 1%
- Cache hit rate > 80%

**Run**:
```bash
k6 run load-tests/database-queries.test.js
```

---

### 3. `cache-performance.test.js`

**Purpose**: Specifically tests cache layer performance.

**What it tests**:
- Agent config cache hit rate
- Model mapping cache hit rate
- RAG embedding cache hit rate
- Cached vs uncached response times

**Load profile**:
- Quick ramp: 30s to 100 users
- Sustained: 2 min at 100 users
- Spike: 30s to 200 users
- Sustained spike: 2 min at 200 users
- Ramp down: 30s to 0 users

**Test strategy**:
- Uses limited data sets to maximize cache hits
- 10 agent IDs (maximize reuse)
- 5 RAG queries (maximize embedding cache hits)
- Limited model type combinations

**Success criteria**:
- Cache hit rate > 80%
- Cached requests: p95 < 50ms
- Uncached requests: p95 < 500ms
- Error rate < 1%

**Run**:
```bash
k6 run load-tests/cache-performance.test.js
```

---

## Running Tests

### Basic Usage

```bash
# Run a test
k6 run load-tests/agent-message.test.js

# Run with custom API URL
API_URL=https://staging-api.flowforge.com k6 run load-tests/agent-message.test.js

# Run with authentication token
API_TOKEN=your-token-here k6 run load-tests/agent-message.test.js
```

### With Custom Duration

```bash
# Override test duration (all stages 1 minute)
k6 run --duration 1m load-tests/agent-message.test.js

# Run for specific number of iterations
k6 run --iterations 1000 load-tests/agent-message.test.js
```

### Output Formats

```bash
# JSON output
k6 run --out json=results.json load-tests/agent-message.test.js

# CSV output
k6 run --out csv=results.csv load-tests/agent-message.test.js

# InfluxDB output (for Grafana)
k6 run --out influxdb=http://localhost:8086/k6 load-tests/agent-message.test.js
```

### Cloud Execution

```bash
# Run on k6 Cloud
k6 cloud load-tests/agent-message.test.js

# Requires k6 Cloud account and login
k6 login cloud
```

---

## Docker Usage

```bash
# Run test in Docker
docker run --rm -i grafana/k6 run - <load-tests/agent-message.test.js

# With environment variables
docker run --rm \
  -e API_URL=http://host.docker.internal:3006 \
  -i grafana/k6 run - <load-tests/agent-message.test.js

# With volume mount (for output files)
docker run --rm \
  -v $(pwd)/load-tests:/scripts \
  -v $(pwd)/results:/results \
  grafana/k6 run /scripts/agent-message.test.js --out json=/results/output.json
```

---

## Interpreting Results

### Key Metrics

#### HTTP Metrics

- **http_reqs**: Total HTTP requests
- **http_req_duration**: Request duration (p50, p90, p95, p99)
- **http_req_failed**: Failed request rate
- **http_req_waiting**: Time waiting for response

#### Custom Metrics

- **cache_hit_rate**: Percentage of cache hits
- **message_processing_time**: Message queue latency
- **query_duration**: Database query duration

### Example Output

```
     ✓ status is 200
     ✓ response has data
     ✓ response time < 500ms

     checks.........................: 100.00% ✓ 15234      ✗ 0
     data_received..................: 45 MB   150 kB/s
     data_sent......................: 8.9 MB  30 kB/s
     http_req_duration..............: avg=125ms  min=23ms   med=89ms   max=1.2s   p(90)=245ms p(95)=389ms
     http_req_failed................: 0.00%   ✓ 0          ✗ 15234
     http_reqs......................: 15234   50.78/s
     iteration_duration.............: avg=1.2s   min=523ms  med=1.1s   max=2.5s   p(90)=1.8s  p(95)=2.1s
     iterations.....................: 15234   50.78/s
     vus............................: 100     min=0        max=200
     vus_max........................: 200     min=200      max=200

     cache_hit_rate.................: 87.3%   ✓ 13289      ✗ 1945
```

### What to Look For

#### ✅ Good Performance

- **p95 latency < threshold**: 95% of requests meet SLA
- **Error rate < 1%**: High reliability
- **Cache hit rate > 80%**: Effective caching
- **Throughput increasing with load**: Scales well

#### 🚨 Performance Issues

- **p95 latency increasing**: Bottleneck or saturation
- **Error rate > 5%**: System instability
- **Cache hit rate < 50%**: Poor cache effectiveness
- **Throughput plateauing**: Hit capacity limit

---

## Performance Baselines

### Expected Performance (Development)

| Metric                      | Target    | Acceptable | Poor     |
|-----------------------------|-----------|------------|----------|
| Agent message queue (p95)   | <500ms    | <1s        | >2s      |
| Database queries (p95)      | <100ms    | <500ms     | >1s      |
| Cached queries (p95)        | <50ms     | <100ms     | >200ms   |
| Cache hit rate              | >80%      | >60%       | <50%     |
| Error rate                  | <0.1%     | <1%        | >5%      |
| Throughput (messages/sec)   | >100      | >50        | <25      |

### Expected Performance (Production)

| Metric                      | Target    | Acceptable | Poor     |
|-----------------------------|-----------|------------|----------|
| Agent message queue (p95)   | <200ms    | <500ms     | >1s      |
| Database queries (p95)      | <50ms     | <200ms     | >500ms   |
| Cached queries (p95)        | <20ms     | <50ms      | >100ms   |
| Cache hit rate              | >90%      | >80%       | <70%     |
| Error rate                  | <0.01%    | <0.1%      | >1%      |
| Throughput (messages/sec)   | >500      | >200       | <100     |

---

## Continuous Load Testing

### Scheduled Tests

Run load tests regularly to detect regressions:

```bash
# GitHub Actions / CI Pipeline
name: Load Test

on:
  schedule:
    - cron: '0 2 * * *'  # Daily at 2 AM
  workflow_dispatch:      # Manual trigger

jobs:
  load-test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v2
      - name: Install k6
        run: |
          sudo gpg -k
          sudo gpg --no-default-keyring --keyring /usr/share/keyrings/k6-archive-keyring.gpg --keyserver hkp://keyserver.ubuntu.com:80 --recv-keys C5AD17C747E3415A3642D57D77C6C491D6AC1D69
          echo "deb [signed-by=/usr/share/keyrings/k6-archive-keyring.gpg] https://dl.k6.io/deb stable main" | sudo tee /etc/apt/sources.list.d/k6.list
          sudo apt-get update
          sudo apt-get install k6
      - name: Run load tests
        run: |
          k6 run --out json=results.json load-tests/agent-message.test.js
      - name: Upload results
        uses: actions/upload-artifact@v2
        with:
          name: load-test-results
          path: results.json
```

---

## Troubleshooting

### High Error Rate

**Symptom**: Error rate > 5%

**Possible Causes**:
- Database connection pool exhausted
- Redis connection limit reached
- Application server CPU/memory saturated
- Network issues

**Debug**:
```bash
# Run with verbose output
k6 run --http-debug load-tests/agent-message.test.js

# Reduce load to isolate issue
k6 run --vus 10 --duration 1m load-tests/agent-message.test.js
```

### Slow Response Times

**Symptom**: p95 > threshold

**Possible Causes**:
- Slow database queries (missing indexes)
- Cache misses (check cache hit rate)
- N+1 queries
- CPU/memory saturation

**Debug**:
```bash
# Monitor during test
# Terminal 1: Run load test
k6 run load-tests/agent-message.test.js

# Terminal 2: Monitor resources
docker stats

# Terminal 3: Monitor database
psql -c "SELECT * FROM pg_stat_activity WHERE state = 'active';"
```

### Low Throughput

**Symptom**: Throughput plateaus despite increasing VUs

**Possible Causes**:
- Hit system capacity limit
- Thread pool saturation
- Database connection limit
- Network bandwidth limit

**Debug**:
- Check CPU usage (should be <80%)
- Check connection pool usage
- Monitor network throughput

---

## Best Practices

### 1. Warm Up Phase

Always include a ramp-up period:
```javascript
stages: [
  { duration: '2m', target: 50 },  // Ramp up (warm cache)
  { duration: '5m', target: 50 },  // Sustained load
]
```

### 2. Realistic Data

Use realistic data distribution:
```javascript
// Good: Limited set (simulates real cache behavior)
const AGENT_IDS = Array.from({ length: 10 }, (_, i) => `agent-${i}`);

// Bad: Infinite unique IDs (0% cache hit rate)
const agentId = `agent-${Date.now()}`;
```

### 3. Think Time

Add realistic pauses between requests:
```javascript
sleep(Math.random() * 2 + 1); // 1-3 seconds
```

### 4. Monitor During Tests

Watch system metrics during tests:
- CPU usage
- Memory usage
- Database connections
- Cache hit rate
- Error logs

### 5. Baseline Before Changes

Always run tests before making changes:
```bash
# Before optimization
k6 run load-tests/database-queries.test.js > baseline.txt

# After optimization
k6 run load-tests/database-queries.test.js > optimized.txt

# Compare
diff baseline.txt optimized.txt
```

---

## Next Steps

1. **Establish Baseline**: Run all tests against development environment
2. **Document Results**: Record metrics in `PERFORMANCE_BASELINE.md`
3. **Set Alerts**: Configure Grafana alerts based on baselines
4. **CI Integration**: Add load tests to CI pipeline
5. **Regular Testing**: Schedule weekly load tests
6. **Capacity Planning**: Use results to plan infrastructure scaling

---

## References

- [k6 Documentation](https://k6.io/docs/)
- [k6 Examples](https://k6.io/docs/examples/)
- [k6 Metrics](https://k6.io/docs/using-k6/metrics/)
- [k6 Thresholds](https://k6.io/docs/using-k6/thresholds/)
