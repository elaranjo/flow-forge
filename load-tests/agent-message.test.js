import http from 'k6/http';
import { check, sleep } from 'k6';
import { Rate, Trend, Counter } from 'k6/metrics';

// Custom metrics
const errorRate = new Rate('errors');
const messageProcessingTime = new Trend('message_processing_time');
const messagesProcessed = new Counter('messages_processed');

// Test configuration
export const options = {
  stages: [
    { duration: '2m', target: 50 },   // Ramp up to 50 users
    { duration: '5m', target: 50 },   // Stay at 50 users
    { duration: '2m', target: 100 },  // Ramp up to 100 users (peak load)
    { duration: '5m', target: 100 },  // Stay at 100 users
    { duration: '2m', target: 0 },    // Ramp down to 0 users
  ],
  thresholds: {
    http_req_duration: ['p(95)<2000'], // 95% of requests should be below 2s
    http_req_failed: ['rate<0.01'],    // Error rate should be less than 1%
    errors: ['rate<0.01'],             // Custom error rate < 1%
  },
};

// Test data
const CONVERSATIONS = Array.from({ length: 100 }, (_, i) => `conv-${i}`);
const MESSAGES = [
  'Olá, preciso de ajuda com meu pedido',
  'Qual o status da minha entrega?',
  'Gostaria de falar com um atendente',
  'Tenho uma dúvida sobre o produto',
  'Como faço para cancelar minha compra?',
  'Preciso trocar um item',
  'Qual o horário de funcionamento?',
  'Vocês entregam na minha região?',
];

export default function () {
  // Select random conversation and message
  const conversationId = CONVERSATIONS[Math.floor(Math.random() * CONVERSATIONS.length)];
  const message = MESSAGES[Math.floor(Math.random() * MESSAGES.length)];

  // Queue message via API
  const payload = JSON.stringify({
    tenantId: 'tenant-loadtest',
    conversationId,
    message,
    channel: 'inbox',
  });

  const params = {
    headers: {
      'Content-Type': 'application/json',
      // TODO: Add authentication token
      // 'Authorization': `Bearer ${__ENV.API_TOKEN}`,
    },
  };

  const startTime = new Date().getTime();

  const response = http.post(
    `${__ENV.API_URL || 'http://localhost:3006'}/api/queue/message`,
    payload,
    params,
  );

  const duration = new Date().getTime() - startTime;
  messageProcessingTime.add(duration);

  // Verify response
  const success = check(response, {
    'status is 201': (r) => r.status === 201,
    'response has jobId': (r) => {
      try {
        const body = JSON.parse(r.body);
        return body.jobId !== undefined;
      } catch (e) {
        return false;
      }
    },
    'response time < 2s': (r) => r.timings.duration < 2000,
  });

  if (!success) {
    errorRate.add(1);
  } else {
    messagesProcessed.add(1);
  }

  // Wait between 1-3 seconds before next request (simulate realistic user behavior)
  sleep(Math.random() * 2 + 1);
}

// Teardown function (runs once at the end)
export function teardown(data) {
  console.log('Load test completed');
  console.log(`Total messages processed: ${messagesProcessed.value}`);
}
