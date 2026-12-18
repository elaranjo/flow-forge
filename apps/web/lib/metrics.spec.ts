import test from 'node:test';
import assert from 'node:assert/strict';
import { renderWebMetrics } from './metrics';

test('renderWebMetrics exposes only process up and safe uptime metrics', () => {
  const metrics = renderWebMetrics(12.75);

  assert.match(metrics, /flowforge_web_process_up 1/);
  assert.match(metrics, /flowforge_web_process_uptime_seconds 12\.750/);
  assert.doesNotMatch(metrics, /tenant|token|email|request|path/i);
});

test('renderWebMetrics clamps invalid uptime to zero', () => {
  assert.match(renderWebMetrics(Number.NaN), /flowforge_web_process_uptime_seconds 0\.000/);
  assert.match(renderWebMetrics(-1), /flowforge_web_process_uptime_seconds 0\.000/);
});
