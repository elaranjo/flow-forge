import { Queue } from 'bullmq';
import { updateBullMqQueueSnapshot } from '../metrics/business-metrics';
import { QueueService } from './queue.service';

jest.mock('../metrics/business-metrics', () => ({
  updateBullMqQueueSnapshot: jest.fn(),
}));

describe('QueueService metrics', () => {
  const mockUpdateSnapshot = updateBullMqQueueSnapshot as jest.MockedFunction<typeof updateBullMqQueueSnapshot>;
  let agentQueue: Pick<Queue, 'getJobCounts'>;
  let analyticsQueue: Pick<Queue, 'getJobCounts'>;
  let service: QueueService;

  beforeEach(() => {
    jest.useFakeTimers();
    jest.clearAllMocks();
    agentQueue = { getJobCounts: jest.fn().mockResolvedValue({ waiting: 3, active: 1, completed: 9, failed: 2, delayed: 4, paused: 0 }) };
    analyticsQueue = { getJobCounts: jest.fn().mockResolvedValue({ waiting: 0, active: 0, completed: 5, failed: 0, delayed: 0, paused: 0 }) };
    service = new QueueService(agentQueue as Queue, analyticsQueue as Queue);
  });

  afterEach(() => {
    service.onModuleDestroy();
    jest.useRealTimers();
  });

  it('publishes fixed-label queue state and refreshes it periodically', async () => {
    await service.onModuleInit();

    expect(mockUpdateSnapshot).toHaveBeenCalledWith('agent_messages', {
      healthy: true,
      counts: { waiting: 3, active: 1, completed: 9, failed: 2, delayed: 4, paused: 0 },
    });
    expect(mockUpdateSnapshot).toHaveBeenCalledWith('analytics', {
      healthy: true,
      counts: { waiting: 0, active: 0, completed: 5, failed: 0, delayed: 0, paused: 0 },
    });

    await jest.advanceTimersByTimeAsync(15_000);
    expect(agentQueue.getJobCounts).toHaveBeenCalledTimes(2);
    expect(analyticsQueue.getJobCounts).toHaveBeenCalledTimes(2);
  });

  it('marks the queue and its Redis path unhealthy when the state query fails', async () => {
    analyticsQueue.getJobCounts = jest.fn().mockRejectedValue(new Error('redis unavailable'));

    await service.onModuleInit();

    expect(mockUpdateSnapshot).toHaveBeenCalledWith('analytics', { healthy: false });
  });
});
