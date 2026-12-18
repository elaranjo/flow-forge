import { condition, defineSignal, proxyActivities, setHandler } from '@temporalio/workflow';
import type * as activities from '../activities';

const { executeSalesSequenceStep, finishSalesSequenceExecution } = proxyActivities<typeof activities>({
  startToCloseTimeout: '2 minutes',
  retry: { initialInterval: '2 seconds', maximumInterval: '1 minute', maximumAttempts: 4 },
});

export const cancelSalesSequence = defineSignal('cancelSalesSequence');
export const pauseSalesSequence = defineSignal('pauseSalesSequence');
export const resumeSalesSequence = defineSignal('resumeSalesSequence');

export interface SalesSequenceStep {
  id: string;
  delayMinutes: number;
  subject: string;
  body: string;
}

export interface SalesSequenceWorkflowInput {
  executionId: string;
  steps: SalesSequenceStep[];
}

export async function salesSequenceWorkflow(input: SalesSequenceWorkflowInput): Promise<{ status: 'COMPLETED' | 'CANCELLED' }> {
  let cancelled = false;
  let paused = false;
  setHandler(cancelSalesSequence, () => { cancelled = true; });
  setHandler(pauseSalesSequence, () => { paused = true; });
  setHandler(resumeSalesSequence, () => { paused = false; });
  const finishCancelled = async () => {
    await finishSalesSequenceExecution({ executionId: input.executionId, status: 'CANCELLED' });
    return { status: 'CANCELLED' as const };
  };

  for (const step of input.steps) {
    if (cancelled) {
      return finishCancelled();
    }
    await condition(() => !paused || cancelled);
    if (cancelled) {
      return finishCancelled();
    }
    let remaining = Math.max(0, step.delayMinutes) * 60_000;
    while (remaining > 0) {
      const segmentStartedAt = Date.now();
      const changed = await condition(() => paused || cancelled, remaining);
      remaining = Math.max(0, remaining - (Date.now() - segmentStartedAt));
      if (cancelled) return finishCancelled();
      if (changed && paused) {
        await condition(() => !paused || cancelled);
        if (cancelled) return finishCancelled();
      }
    }
    if (cancelled) return finishCancelled();
    while (true) {
      const result = await executeSalesSequenceStep({ executionId: input.executionId, stepId: step.id });
      if (result.status === 'CANCELLED') return finishCancelled();
      if (result.status === 'SENT') break;
      const resumeAt = result.resumeAt ? Date.parse(result.resumeAt) : Number.NaN;
      if (!Number.isFinite(resumeAt)) throw new Error('Deferred sales sequence step did not provide a valid resume time');
      while (!cancelled && Date.now() < resumeAt) {
        const changed = await condition(() => paused || cancelled, Math.max(1, resumeAt - Date.now()));
        if (cancelled) return finishCancelled();
        if (changed && paused) await condition(() => !paused || cancelled);
      }
      if (cancelled) return finishCancelled();
      if (paused) await condition(() => !paused || cancelled);
      if (cancelled) return finishCancelled();
    }
  }
  await finishSalesSequenceExecution({ executionId: input.executionId, status: cancelled ? 'CANCELLED' : 'COMPLETED' });
  return { status: cancelled ? 'CANCELLED' : 'COMPLETED' };
}
