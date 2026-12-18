import assert from 'node:assert/strict';
import { test } from 'node:test';
import { executeSalesSequenceStep, finishSalesSequenceExecution } from './sales-sequence';

const originalApiUrl = process.env.API_URL;
const originalWorkerToken = process.env.SEQUENCE_WORKER_TOKEN;
const originalFetch = globalThis.fetch;

function restoreEnvironment(): void {
  if (originalApiUrl === undefined) delete process.env.API_URL;
  else process.env.API_URL = originalApiUrl;
  if (originalWorkerToken === undefined) delete process.env.SEQUENCE_WORKER_TOKEN;
  else process.env.SEQUENCE_WORKER_TOKEN = originalWorkerToken;
  globalThis.fetch = originalFetch;
}

test('executeSalesSequenceStep calls the authenticated API send route', async () => {
  process.env.API_URL = 'http://api.test/';
  process.env.SEQUENCE_WORKER_TOKEN = 'worker-secret';
  let requestUrl = '';
  let requestInit: RequestInit | undefined;
  globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    requestUrl = String(input);
    requestInit = init;
    return Response.json({ result: { status: 'SENT' } }, { status: 200 });
  }) as typeof fetch;

  try {
    await executeSalesSequenceStep({ executionId: 'run/1', stepId: 'step 1' });
    assert.equal(requestUrl, 'http://api.test/api/internal/sales-sequences/run%2F1/steps/step%201/send');
    assert.equal(requestInit?.method, 'POST');
    assert.equal((requestInit?.headers as Record<string, string>)['x-sequence-worker-token'], 'worker-secret');
  } finally {
    restoreEnvironment();
  }
});

test('finishSalesSequenceExecution posts the terminal status to the API', async () => {
  process.env.API_URL = 'http://api.test';
  process.env.SEQUENCE_WORKER_TOKEN = 'worker-secret';
  let requestUrl = '';
  let requestInit: RequestInit | undefined;
  globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    requestUrl = String(input);
    requestInit = init;
    return new Response(null, { status: 200 });
  }) as typeof fetch;

  try {
    await finishSalesSequenceExecution({ executionId: 'run-1', status: 'CANCELLED' });
    assert.equal(requestUrl, 'http://api.test/api/internal/sales-sequences/run-1/finish');
    assert.equal(JSON.parse(String(requestInit?.body)).status, 'CANCELLED');
  } finally {
    restoreEnvironment();
  }
});
