import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { randomUUID } from 'node:crypto';
import { resolve } from 'node:path';
import { test } from 'node:test';
import { NativeConnection, Worker } from '@temporalio/worker';

const apiRequire = createRequire(resolve(__dirname, '../../api/package.json'));
const { Connection, Client } = apiRequire('@temporalio/client');

function withTimeout<T>(promise: Promise<T>, timeoutMs: number, label: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;
  return Promise.race([
    promise,
    new Promise<T>((_, reject) => {
      timer = setTimeout(() => reject(new Error(`Timed out waiting for ${label}`)), timeoutMs);
    }),
  ]).finally(() => clearTimeout(timer));
}

test('resumes a durable sequence wait after worker restart without repeating a completed step', { timeout: 150_000 }, async () => {
  const address = process.env.TEMPORAL_ADDRESS || 'localhost:7233';
  const namespace = process.env.TEMPORAL_NAMESPACE || 'default';
  const taskQueue = `sales-sequence-restart-${randomUUID()}`;
  const workflowId = `sales-sequence-restart-${randomUUID()}`;
  const clientConnection = await Connection.connect({ address });
  const client = new Client({ connection: clientConnection, namespace });
  const executedSteps: string[] = [];
  let resolveFirstStep!: () => void;
  const firstStepCompleted = new Promise<void>((resolvePromise) => { resolveFirstStep = resolvePromise; });
  const activities = {
    executeSalesSequenceStep: async (input: { executionId: string; stepId: string }) => {
      executedSteps.push(input.stepId);
      if (input.stepId === 'step-1') resolveFirstStep();
      return { status: 'SENT' as const };
    },
    finishSalesSequenceExecution: async () => undefined,
  };
  let worker: Worker | undefined;
  let workerRun: Promise<void> | undefined;
  let nativeConnection: NativeConnection | undefined;

  const startWorker = async (): Promise<void> => {
    nativeConnection = await NativeConnection.connect({ address });
    const activeWorker = await Worker.create({
      connection: nativeConnection,
      namespace,
      taskQueue,
      workflowsPath: require.resolve('./index'),
      activities,
    });
    worker = activeWorker;
    workerRun = activeWorker.run();
  };

  try {
    await startWorker();
    const handle = await client.workflow.start('salesSequenceWorkflow', {
      workflowId,
      taskQueue,
      args: [{
        executionId: workflowId,
        steps: [
          { id: 'step-1', delayMinutes: 0, subject: 'First', body: 'First step' },
          { id: 'step-2', delayMinutes: 1, subject: 'Second', body: 'Second step' },
        ],
      }],
    });

    await withTimeout(firstStepCompleted, 30_000, 'the first confirmed sequence step');
    await new Promise((resolvePromise) => setTimeout(resolvePromise, 500));
    if (!worker || !workerRun) throw new Error('Temporal worker was not started');
    const firstWorker = worker;
    const firstWorkerRun = workerRun;
    await firstWorker.shutdown();
    await firstWorkerRun;
    worker = undefined;
    workerRun = undefined;
    await nativeConnection?.close();
    nativeConnection = undefined;

    await startWorker();
    const result = await withTimeout(handle.result(), 90_000, 'the resumed sequence workflow');

    assert.deepEqual(result, { status: 'COMPLETED' });
    assert.deepEqual(executedSteps, ['step-1', 'step-2']);
  } finally {
    await worker?.shutdown();
    await workerRun?.catch(() => undefined);
    await nativeConnection?.close();
    await clientConnection.close();
  }
});
