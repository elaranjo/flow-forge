import { JobStatus } from '@prisma/client';
import { JobsService } from './jobs.service';
import type { PrismaService } from '../../prisma/prisma.service';

describe('JobsService.getQueueHealth', () => {
  const jobGroupByMock = jest.fn();
  const jobFindManyMock = jest.fn();
  const deadLetterCountMock = jest.fn();

  const prismaMock = {
    job: {
      groupBy: jobGroupByMock,
      findMany: jobFindManyMock,
    },
    deadLetterJob: {
      count: deadLetterCountMock,
    },
  } as unknown as PrismaService;

  const service = new JobsService(prismaMock);

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('should aggregate status counts, DLQ metrics, and average queue time', async () => {
    jobGroupByMock.mockResolvedValue([
      { status: JobStatus.QUEUED, _count: { _all: 2 } },
      { status: JobStatus.RUNNING, _count: { _all: 1 } },
      { status: JobStatus.SUCCESS, _count: { _all: 5 } },
    ]);

    deadLetterCountMock.mockResolvedValueOnce(1).mockResolvedValueOnce(3);

    const base = new Date('2025-01-01T00:00:00.000Z');
    jobFindManyMock.mockResolvedValue([
      { createdAt: base, startedAt: new Date(base.getTime() + 1_000) },
      { createdAt: new Date(base.getTime() + 10_000), startedAt: new Date(base.getTime() + 12_000) },
    ]);

    const snapshot = await service.getQueueHealth('tenant-1');

    expect(snapshot.statusCounts).toEqual({
      [JobStatus.QUEUED]: 2,
      [JobStatus.RUNNING]: 1,
      [JobStatus.SUCCESS]: 5,
      [JobStatus.FAILED]: 0,
    });
    expect(snapshot.dlq).toEqual({ pending: 1, total: 3 });
    expect(snapshot.sampledJobs).toBe(2);
    expect(snapshot.averageQueueTimeMs).toBe(1500);
  });

  it('should return defaults when there is no activity', async () => {
    jobGroupByMock.mockResolvedValue([]);
    deadLetterCountMock.mockResolvedValueOnce(0).mockResolvedValueOnce(0);
    jobFindManyMock.mockResolvedValue([]);

    const snapshot = await service.getQueueHealth('tenant-2');

    expect(snapshot.statusCounts).toEqual({
      [JobStatus.QUEUED]: 0,
      [JobStatus.RUNNING]: 0,
      [JobStatus.SUCCESS]: 0,
      [JobStatus.FAILED]: 0,
    });
    expect(snapshot.dlq).toEqual({ pending: 0, total: 0 });
    expect(snapshot.sampledJobs).toBe(0);
    expect(snapshot.averageQueueTimeMs).toBeNull();
  });
});
