export async function executeSalesSequenceStep(input: { executionId: string; stepId: string }): Promise<{ status: 'SENT' | 'CANCELLED' | 'DEFERRED'; resumeAt?: string }> {
  const apiUrl = process.env.API_URL;
  const token = process.env.SEQUENCE_WORKER_TOKEN;
  if (!apiUrl || !token) throw new Error('Sales sequence API_URL and SEQUENCE_WORKER_TOKEN are required');
  const baseUrl = apiUrl.replace(/\/+$/, '');
  const response = await fetch(`${baseUrl}/api/internal/sales-sequences/${encodeURIComponent(input.executionId)}/steps/${encodeURIComponent(input.stepId)}/send`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-sequence-worker-token': token },
  });
  if (!response.ok) throw new Error(`Sales sequence step failed with HTTP ${response.status}`);
  const body = await response.json() as { result?: { status?: string; resumeAt?: string } };
  if (!body.result || !['SENT', 'CANCELLED', 'DEFERRED'].includes(body.result.status ?? '')) throw new Error('Sales sequence step returned an invalid result');
  return body.result as { status: 'SENT' | 'CANCELLED' | 'DEFERRED'; resumeAt?: string };
}

export async function finishSalesSequenceExecution(input: { executionId: string; status: 'COMPLETED' | 'CANCELLED' }): Promise<void> {
  const apiUrl = process.env.API_URL;
  const token = process.env.SEQUENCE_WORKER_TOKEN;
  if (!apiUrl || !token) throw new Error('Sales sequence API_URL and SEQUENCE_WORKER_TOKEN are required');
  const baseUrl = apiUrl.replace(/\/+$/, '');
  const response = await fetch(`${baseUrl}/api/internal/sales-sequences/${encodeURIComponent(input.executionId)}/finish`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'x-sequence-worker-token': token }, body: JSON.stringify(input),
  });
  if (!response.ok) throw new Error(`Sales sequence completion failed with HTTP ${response.status}`);
}
