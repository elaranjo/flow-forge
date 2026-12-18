import { TemporalOutboxService } from './temporal-outbox.service';
import * as businessMetrics from '../../metrics/business-metrics';

describe('TemporalOutboxService', () => {
  const prisma = {
    temporalCommand: { upsert: jest.fn(), findFirst: jest.fn(), updateMany: jest.fn(), groupBy: jest.fn().mockResolvedValue([]) },
    workflowExecution: { updateMany: jest.fn() },
    salesSequenceExecution: { updateMany: jest.fn() },
  };
  let service: TemporalOutboxService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new TemporalOutboxService(prisma as never);
  });

  afterEach(() => jest.restoreAllMocks());

  it('writes a stable workflow start command through the caller transaction', async () => {
    const upsert = jest.fn().mockResolvedValue({ id: 'command-1', status: 'QUEUED' });
    const transaction = { temporalCommand: { upsert } };

    await service.enqueueStartInTransaction(transaction as never, {
      tenantId: 'tenant-1',
      workflowId: 'dsl-flow-1-run-1',
      workflowType: 'dynamicDslWorkflow',
      taskQueue: 'flowforge-workflows',
      args: [{ executionId: 'run-1' }],
      idempotencyKey: 'tenant-1:run-1:START',
    });

    expect(upsert).toHaveBeenCalledWith(expect.objectContaining({
      where: { idempotencyKey: 'tenant-1:run-1:START' },
      create: expect.objectContaining({
        tenantId: 'tenant-1',
        workflowId: 'dsl-flow-1-run-1',
        commandType: 'START',
        payload: { workflowType: 'dynamicDslWorkflow', taskQueue: 'flowforge-workflows', args: [{ executionId: 'run-1' }] },
      }),
    }));
  });

  it('publishes outbox status volume and oldest pending age without tenant labels', async () => {
    const updateSnapshot = jest.spyOn(businessMetrics, 'updateTemporalOutboxSnapshot');
    const createdAt = new Date(Date.now() - 90_000);
    prisma.temporalCommand.groupBy.mockResolvedValue([
      { status: 'QUEUED', _count: { _all: 2 } },
      { status: 'COMPLETED', _count: { _all: 5 } },
      { status: 'DEAD_LETTER', _count: { _all: 1 } },
    ]);
    prisma.temporalCommand.findFirst.mockResolvedValue({ createdAt });

    await (service as unknown as { refreshMetrics: () => Promise<void> }).refreshMetrics();

    expect(prisma.temporalCommand.groupBy).toHaveBeenCalledWith({ by: ['status'], _count: { _all: true } });
    expect(prisma.temporalCommand.findFirst).toHaveBeenCalledWith(expect.objectContaining({
      where: { status: { in: ['QUEUED', 'PROCESSING', 'RETRY'] } },
      orderBy: { createdAt: 'asc' },
      select: { createdAt: true },
    }));
    expect(updateSnapshot).toHaveBeenCalledWith(expect.objectContaining({
      counts: { QUEUED: 2, COMPLETED: 5, DEAD_LETTER: 1 },
      oldestPendingAgeSeconds: expect.any(Number),
    }));
    const metrics = updateSnapshot.mock.calls[0]?.[0];
    expect(metrics?.oldestPendingAgeSeconds).toBeGreaterThanOrEqual(89);
    expect(Object.keys(metrics?.counts ?? {})).not.toContain('tenantId');
    updateSnapshot.mockRestore();
  });

  it('does not connect to Temporal when there is no due command', async () => {
    prisma.temporalCommand.findFirst.mockResolvedValue(null);
    const createClient = jest.spyOn(service as never, 'createClient' as never);

    await service.dispatchPending();

    expect(createClient).not.toHaveBeenCalled();
    expect(prisma.temporalCommand.updateMany).not.toHaveBeenCalled();
  });

  it('claims and dispatches a queued start, then marks the linked execution running', async () => {
    const command = {
      id: 'command-1',
      sequence: 1,
      workflowId: 'dsl-flow-1-run-1',
      commandType: 'START',
      signalName: null,
      payload: { workflowType: 'dynamicDslWorkflow', taskQueue: 'flowforge-workflows', args: [{ executionId: 'run-1' }] },
      idempotencyKey: 'tenant-1:run-1:START',
      status: 'QUEUED',
      attemptCount: 0,
    };
    prisma.temporalCommand.findFirst
      .mockResolvedValueOnce({ id: command.id })
      .mockResolvedValueOnce(command)
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce(null);
    prisma.temporalCommand.updateMany.mockResolvedValue({ count: 1 });
    const start = jest.fn().mockResolvedValue(undefined);
    const close = jest.fn().mockResolvedValue(undefined);
    const client = { workflow: { start } };
    jest.spyOn(service as never, 'createClient' as never).mockResolvedValue({ client, connection: { close } } as never);

    await service.dispatchPending();

    expect(start).toHaveBeenCalledWith('dynamicDslWorkflow', expect.objectContaining({
      workflowId: 'dsl-flow-1-run-1',
      taskQueue: 'flowforge-workflows',
    }));
    expect(prisma.temporalCommand.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 'command-1', status: 'PROCESSING' },
      data: expect.objectContaining({ status: 'COMPLETED', processedAt: expect.any(Date) }),
    }));
    expect(prisma.workflowExecution.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 'run-1', status: 'QUEUED' },
      data: expect.objectContaining({ status: 'RUNNING', startedAt: expect.any(Date) }),
    }));
    expect(close).toHaveBeenCalledTimes(1);
  });

  it('retries a failed dispatch without blocking an API caller or exposing raw error detail', async () => {
    const command = {
      id: 'command-2', sequence: 2, workflowId: 'wf-2', commandType: 'START', signalName: null,
      payload: { workflowType: 'dynamicDslWorkflow', taskQueue: 'flowforge-workflows', args: [] },
      idempotencyKey: 'tenant-1:run-2:START', status: 'QUEUED', attemptCount: 0,
    };
    prisma.temporalCommand.findFirst
      .mockResolvedValueOnce({ id: command.id })
      .mockResolvedValueOnce(command)
      .mockResolvedValueOnce(null);
    prisma.temporalCommand.updateMany.mockResolvedValue({ count: 1 });
    const start = jest.fn().mockRejectedValue(new Error('transport failed with sensitive payload text'));
    const close = jest.fn().mockResolvedValue(undefined);
    jest.spyOn(service as never, 'createClient' as never).mockResolvedValue({ client: { workflow: { start } }, connection: { close } } as never);

    await service.dispatchPending();

    const calls = prisma.temporalCommand.updateMany.mock.calls;
    const retryUpdate = calls[calls.length - 1]?.[0];
    expect(retryUpdate.data.status).toBe('RETRY');
    expect(retryUpdate.data.lastErrorCode).toBe('Error');
    expect(retryUpdate.data.lastErrorCode).not.toContain('sensitive payload');
  });
});
