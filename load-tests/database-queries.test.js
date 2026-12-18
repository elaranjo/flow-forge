import http from 'k6/http';
import { check, sleep } from 'k6';
import { Rate, Trend } from 'k6/metrics';

// Custom metrics
const errorRate = new Rate('errors');
const queryDuration = new Trend('query_duration');
const cacheHitRate = new Rate('cache_hits');

// Test configuration for database queries
export const options = {
  stages: [
    { duration: '1m', target: 20 },   // Ramp up to 20 concurrent users
    { duration: '3m', target: 20 },   // Stay at 20 users
    { duration: '1m', target: 50 },   // Spike to 50 users
    { duration: '3m', target: 50 },   // Stay at 50 users
    { duration: '1m', target: 0 },    // Ramp down
  ],
  thresholds: {
    http_req_duration: ['p(95)<500'],  // 95% of queries should be below 500ms
    http_req_failed: ['rate<0.01'],    // Error rate < 1%
    errors: ['rate<0.01'],
    cache_hits: ['rate>0.8'],          // Cache hit rate > 80%
  },
};

const BASE_URL = __ENV.API_URL || 'http://localhost:3006';

// Test scenarios
const scenarios = [
  {
    name: 'List Agents',
    endpoint: '/api/agents',
    method: 'GET',
    weight: 40, // 40% of requests
  },
  {
    name: 'Get Agent Details',
    endpoint: '/api/agents/agent-123',
    method: 'GET',
    weight: 30, // 30% of requests
  },
  {
    name: 'Get Agent Executions',
    endpoint: '/api/agents/agent-123/executions',
    method: 'GET',
    weight: 20, // 20% of requests
  },
  {
    name: 'Search Messages',
    endpoint: '/api/messages?conversationId=conv-123',
    method: 'GET',
    weight: 10, // 10% of requests
  },
];

export default function () {
  // Select scenario based on weight
  const rand = Math.random() * 100;
  let cumulativeWeight = 0;
  let selectedScenario = scenarios[0];

  for (const scenario of scenarios) {
    cumulativeWeight += scenario.weight;
    if (rand < cumulativeWeight) {
      selectedScenario = scenario;
      break;
    }
  }

  const params = {
    headers: {
      'Content-Type': 'application/json',
      // TODO: Add authentication token
      // 'Authorization': `Bearer ${__ENV.API_TOKEN}`,
    },
  };

  const startTime = new Date().getTime();

  const response = http.get(
    `${BASE_URL}${selectedScenario.endpoint}`,
    params,
  );

  const duration = new Date().getTime() - startTime;
  queryDuration.add(duration);

  // Check for cache hit (custom header from server)
  const cacheHit = response.headers['X-Cache-Hit'] === 'true';
  cacheHitRate.add(cacheHit ? 1 : 0);

  // Verify response
  const success = check(response, {
    'status is 200': (r) => r.status === 200,
    'response has data': (r) => {
      try {
        const body = JSON.parse(r.body);
        return body !== null;
      } catch (e) {
        return false;
      }
    },
    'response time < 500ms': (r) => r.timings.duration < 500,
  });

  if (!success) {
    errorRate.add(1);
  }

  // Think time between requests
  sleep(Math.random() * 1 + 0.5); // 0.5-1.5 seconds
}

// Setup function (runs once at the start)
export function setup() {
  console.log('Starting database query load test');
  console.log(`Target URL: ${BASE_URL}`);
}
