import http from 'k6/http';
import { check, sleep } from 'k6';
import { Rate, Trend, Counter } from 'k6/metrics';

// Custom metrics
const cacheHits = new Counter('cache_hits');
const cacheMisses = new Counter('cache_misses');
const cacheHitRate = new Rate('cache_hit_rate');
const cachedResponseTime = new Trend('cached_response_time');
const uncachedResponseTime = new Trend('uncached_response_time');

// Test configuration - high concurrency to stress cache
export const options = {
  stages: [
    { duration: '30s', target: 100 },  // Quick ramp to 100 users
    { duration: '2m', target: 100 },   // Sustained load
    { duration: '30s', target: 200 },  // Spike to 200 users
    { duration: '2m', target: 200 },   // Sustained spike
    { duration: '30s', target: 0 },    // Ramp down
  ],
  thresholds: {
    cache_hit_rate: ['rate>0.8'],               // Cache hit rate > 80%
    cached_response_time: ['p(95)<50'],         // Cached requests < 50ms
    uncached_response_time: ['p(95)<500'],      // Uncached requests < 500ms
    http_req_failed: ['rate<0.01'],             // Error rate < 1%
  },
};

const BASE_URL = __ENV.API_URL || 'http://localhost:3006';

// Limited set of agent IDs to maximize cache hits
const AGENT_IDS = Array.from({ length: 10 }, (_, i) => `agent-${i}`);

// Limited set of queries to maximize embedding cache hits
const RAG_QUERIES = [
  'How do I reset my password?',
  'What are your business hours?',
  'How do I contact support?',
  'What is your refund policy?',
  'How do I track my order?',
];

export default function () {
  const testType = Math.random();

  if (testType < 0.4) {
    // 40% - Test agent config cache
    testAgentCache();
  } else if (testType < 0.7) {
    // 30% - Test model mapping cache
    testModelMappingCache();
  } else {
    // 30% - Test RAG embedding cache
    testEmbeddingCache();
  }

  sleep(0.1); // Minimal sleep for high throughput
}

function testAgentCache() {
  // Select from limited set to maximize cache hits
  const agentId = AGENT_IDS[Math.floor(Math.random() * AGENT_IDS.length)];

  const response = http.get(
    `${BASE_URL}/api/agents/${agentId}`,
    {
      headers: {
        'Content-Type': 'application/json',
      },
    },
  );

  trackCacheMetrics(response, 'agent');
}

function testModelMappingCache() {
  // Limited model type combinations to maximize cache hits
  const modelTypes = ['SMART', 'EFFICIENT', 'GENERAL_PURPOSE'];
  const modelSizes = ['SMALL', 'MEDIUM', 'LARGE'];

  const modelType = modelTypes[Math.floor(Math.random() * modelTypes.length)];
  const modelSize = modelSizes[Math.floor(Math.random() * modelSizes.length)];

  const response = http.get(
    `${BASE_URL}/api/models/mapping?type=${modelType}&size=${modelSize}`,
    {
      headers: {
        'Content-Type': 'application/json',
      },
    },
  );

  trackCacheMetrics(response, 'model-mapping');
}

function testEmbeddingCache() {
  // Use limited query set to maximize embedding cache hits
  const query = RAG_QUERIES[Math.floor(Math.random() * RAG_QUERIES.length)];

  const response = http.post(
    `${BASE_URL}/api/knowledge/search`,
    JSON.stringify({
      agentId: 'agent-1',
      query,
      topK: 5,
    }),
    {
      headers: {
        'Content-Type': 'application/json',
      },
    },
  );

  trackCacheMetrics(response, 'embedding');
}

function trackCacheMetrics(response, cacheType) {
  const duration = response.timings.duration;

  // Check if response came from cache (custom header)
  const cacheHit = response.headers['X-Cache-Hit'] === 'true' ||
                   response.headers['X-Cache'] === 'HIT';

  if (cacheHit) {
    cacheHits.add(1);
    cacheHitRate.add(1);
    cachedResponseTime.add(duration);
  } else {
    cacheMisses.add(1);
    cacheHitRate.add(0);
    uncachedResponseTime.add(duration);
  }

  check(response, {
    [`${cacheType}: status is 200`]: (r) => r.status === 200,
    [`${cacheType}: has data`]: (r) => {
      try {
        return JSON.parse(r.body) !== null;
      } catch (e) {
        return false;
      }
    },
  });
}

export function setup() {
  console.log('Starting cache performance test');
  console.log('Testing cache layers: Agent configs, Model mappings, RAG embeddings');
}

export function teardown(data) {
  console.log('Cache performance test completed');
  console.log(`Cache hits: ${cacheHits.value}`);
  console.log(`Cache misses: ${cacheMisses.value}`);

  const totalRequests = cacheHits.value + cacheMisses.value;
  const hitRate = totalRequests > 0 ? (cacheHits.value / totalRequests * 100).toFixed(2) : 0;

  console.log(`Cache hit rate: ${hitRate}%`);
}
