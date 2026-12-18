# Cache Strategy Documentation

## Overview

FlowForge implements a multi-layer caching strategy using Redis to optimize performance and reduce database/API load. This document describes the caching strategy, invalidation patterns, and monitoring approach.

## Cache Layers

### 1. Agent Configuration Cache

**Purpose**: Reduce database queries for frequently accessed agent configurations

**Implementation**: `AgentService.get()`

**Key Pattern**: `agent:{tenantId}:{agentId}`

**TTL**: 5 minutes (300,000ms)

**Invalidation**: Automatic on agent update via `AgentService.update()`

**Metrics**:
- `cache_hits_total{cache_type="agent"}`
- `cache_misses_total{cache_type="agent"}`

### 2. Model Mappings Cache

**Purpose**: Reduce database queries for LLM model resolution

**Implementation**: `LLMService.resolveModelConfig()`

**Key Pattern**: `model-mapping:{modelType}:{modelSize}`

**TTL**: 1 hour (3,600,000ms)

**Rationale**: Model mappings rarely change

**Invalidation**: Manual (via Platform Admin configuration changes)

**Metrics**:
- `cache_hits_total{cache_type="model-mapping"}`
- `cache_misses_total{cache_type="model-mapping"}`

### 3. RAG Embeddings Cache

**Purpose**: Reduce OpenAI API calls for repeated queries

**Implementation**: `KnowledgeService.search()`

**Key Pattern**: `embedding:{sha256(query.toLowerCase().trim())}`

**TTL**: 15 minutes (900,000ms)

**Query Normalization**: Queries are normalized (lowercase + trim) to improve cache hit rate

**Invalidation**: TTL-based (no manual invalidation needed)

**Metrics**:
- `cache_hits_total{cache_type="embedding"}`
- `cache_misses_total{cache_type="embedding"}`

## Invalidation Strategies

### 1. Automatic Invalidation (Write-Through)

Used for: Agent configs

**Pattern**: Delete cache entry immediately after database update

```typescript
async update(tenantId: string, data: UpdateAgentInput) {
  const updatedAgent = await this.prisma.agent.update({...});

  // Invalidate cache
  const cacheKey = `agent:${tenantId}:${data.id}`;
  await this.cacheManager.del(cacheKey);

  return updatedAgent;
}
```

**Advantages**:
- Ensures consistency
- Simple to implement
- No stale data risk

**Disadvantages**:
- Slightly higher write latency

### 2. TTL-Based Invalidation

Used for: Model mappings, RAG embeddings

**Pattern**: Set TTL on cache entry, let it expire naturally

**Advantages**:
- No invalidation logic needed
- Simpler code
- Works well for rarely-changing data

**Disadvantages**:
- Potential for stale data during TTL window
- Need to choose appropriate TTL

**TTL Selection Guidelines**:
- **1 hour**: Data that rarely changes (model mappings)
- **15 minutes**: Data with acceptable staleness window (embeddings)
- **5 minutes**: Data that changes frequently (agent configs)

### 3. Manual Invalidation

Used for: Platform admin configuration changes

**Pattern**: Provide admin endpoint to clear specific cache patterns

**Future Implementation**:
```typescript
// POST /admin/cache/invalidate
async invalidateCache(pattern: string) {
  // For Redis, use SCAN + DEL
  // For in-memory, iterate and delete matching keys
}
```

## Cache Warming

### Startup Warming (Future Implementation)

To reduce initial cache misses, warm frequently accessed data on application startup:

```typescript
// app.module.ts
async onModuleInit() {
  // Warm agent configs for active agents
  const activeAgents = await this.prisma.agent.findMany({
    where: { status: 'ACTIVE' },
    take: 100, // Top 100 active agents
  });

  for (const agent of activeAgents) {
    const cacheKey = `agent:${agent.tenantId}:${agent.id}`;
    await this.cacheManager.set(cacheKey, agent, 300000);
  }

  // Warm model mappings
  const mappings = await this.prisma.modelMapping.findMany({
    where: { enabled: true },
  });

  for (const mapping of mappings) {
    const cacheKey = `model-mapping:${mapping.modelType}:${mapping.modelSize}`;
    const credential = await this.prisma.providerCredential.findUnique({
      where: { provider: mapping.provider },
    });

    if (credential?.enabled) {
      const config = {
        provider: mapping.provider,
        model: mapping.model,
        apiKey: credential.apiKey,
        baseUrl: credential.baseUrl,
      };
      await this.cacheManager.set(cacheKey, config, 3600000);
    }
  }

  console.log('[Cache] Warming completed');
}
```

## Monitoring & Metrics

### Cache Hit Ratio

**Formula**: `cache_hits / (cache_hits + cache_misses) * 100`

**Target**: >80% hit ratio for all cache types

**Dashboard Query** (Prometheus):
```promql
# Agent config cache hit ratio
sum(rate(flowforge_api_cache_hits_total{cache_type="agent"}[5m]))
/
(sum(rate(flowforge_api_cache_hits_total{cache_type="agent"}[5m])) + sum(rate(flowforge_api_cache_misses_total{cache_type="agent"}[5m])))
* 100
```

### Cache Operation Latency

**Metric**: `cache_operation_duration_seconds`

**Alert Threshold**: p99 > 100ms

**Dashboard Query**:
```promql
# p99 cache operation latency
histogram_quantile(0.99, rate(flowforge_api_cache_operation_duration_seconds_bucket[5m]))
```

### Memory Usage

Monitor Redis memory usage:
```bash
redis-cli INFO memory
```

**Alert Threshold**: >80% of max memory

## Best Practices

### 1. Cache Key Design

- Use hierarchical namespacing: `{resource}:{tenant}:{id}`
- Normalize input (lowercase, trim) when appropriate
- Use deterministic hashing for complex keys

### 2. TTL Selection

- Consider data volatility
- Balance freshness vs. performance
- Use shorter TTLs for multi-tenant scenarios

### 3. Invalidation

- Prefer automatic invalidation for write operations
- Use TTL for read-heavy, rarely-changing data
- Document all invalidation points

### 4. Error Handling

- Cache failures should NOT break functionality
- Fall back to database/API on cache errors
- Log cache errors for monitoring

```typescript
async get(tenantId: string, id: string) {
  try {
    const cached = await this.cacheManager.get(cacheKey);
    if (cached) return cached;
  } catch (error) {
    this.logger.warn(`Cache get failed: ${error.message}`);
    // Continue to database query
  }

  // Database query...
}
```

### 5. Testing

- Test cache hit/miss scenarios
- Test TTL behavior
- Test invalidation logic
- Test error handling

## Future Improvements

### 1. Distributed Cache Invalidation

For multi-instance deployments, use Redis Pub/Sub for cache invalidation:

```typescript
// Publisher (on write)
await this.redis.publish('cache:invalidate', JSON.stringify({
  pattern: `agent:${tenantId}:${agentId}`,
}));

// Subscriber (all instances)
this.redis.subscribe('cache:invalidate', (message) => {
  const { pattern } = JSON.parse(message);
  await this.cacheManager.del(pattern);
});
```

### 2. Cache Preloading

Implement background jobs to preload frequently accessed data:
- Top agents by execution count
- Recently used model mappings
- Popular RAG queries

### 3. Adaptive TTL

Adjust TTL based on access patterns:
- Increase TTL for frequently accessed items
- Decrease TTL for rarely accessed items
- Use LRU eviction policy

### 4. Cache Compression

For large cached objects (embeddings), consider compression:
```typescript
const compressed = await gzip(JSON.stringify(embedding));
await this.cacheManager.set(key, compressed);
```

## Troubleshooting

### High Cache Miss Rate

**Symptoms**: Hit ratio <50%

**Possible Causes**:
- TTL too short
- High data volatility
- Cache warming not effective
- Key normalization issues

**Solutions**:
- Review TTL settings
- Implement cache warming
- Check key generation logic
- Analyze access patterns

### Cache Memory Issues

**Symptoms**: Redis OOM errors

**Possible Causes**:
- TTL too long
- No eviction policy
- Memory leak
- Unexpected data growth

**Solutions**:
- Review TTL settings
- Configure `maxmemory-policy allkeys-lru` in Redis
- Monitor cache entry sizes
- Implement cache size limits

### Stale Data

**Symptoms**: Users see outdated information

**Possible Causes**:
- Invalidation not working
- TTL too long
- Race conditions

**Solutions**:
- Verify invalidation logic
- Reduce TTL
- Implement versioning
- Use cache-aside pattern

## References

- [Redis Best Practices](https://redis.io/docs/manual/patterns/)
- [Cache-Manager Documentation](https://github.com/node-cache-manager/node-cache-manager)
- [OpenTelemetry Metrics](https://opentelemetry.io/docs/instrumentation/js/manual/)
