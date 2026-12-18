import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { JobStatus, Prisma } from '@prisma/client';

interface CreateJobParams {
  tenantId: string;
  type: string;
  payload: Prisma.InputJsonValue | Prisma.JsonNullValueInput;
  createdBy?: string;
  retryOfId?: string;
  attempt?: number;
}

interface UpdateJobResultParams {
  jobId: string;
  result?: Prisma.InputJsonValue | Prisma.NullableJsonNullValueInput;
  error?: string;
  progress?: number;
}

interface ListJobsParams {
  tenantId: string;
  type?: string;
  status?: JobStatus;
  limit?: number;
  cursor?: string;
}

interface GetJobParams {
  id: string;
  tenantId: string;
}

interface ScheduleRetryParams {
  jobId: string;
  attempt: number;
  error?: string;
}

export interface QueueHealthSnapshot {
  statusCounts: Record<JobStatus, number>;
  dlq: {
    pending: number;
    total: number;
  };
  averageQueueTimeMs: number | null;
  sampledJobs: number;
}

@Injectable()
export class JobsService {
  constructor(private readonly prisma: PrismaService) {}

  async createJob(params: CreateJobParams) {
    return this.prisma.job.create({
      data: {
        tenantId: params.tenantId,
        type: params.type,
        payload: params.payload ?? Prisma.DbNull,
        createdBy: params.createdBy,
        retryOfId: params.retryOfId,
        attempt: params.attempt ?? 1,
      },
    });
  }

  async markRunning(jobId: string) {
    return this.prisma.job.update({
      where: { id: jobId },
      data: {
        status: JobStatus.RUNNING,
        startedAt: new Date(),
      },
    });
  }

  async markSuccess(params: UpdateJobResultParams) {
    return this.prisma.job.update({
      where: { id: params.jobId },
      data: {
        status: JobStatus.SUCCESS,
        finishedAt: new Date(),
        result: params.result ?? Prisma.DbNull,
        progress: params.progress ?? 100,
      },
    });
  }

  async markFailed(params: UpdateJobResultParams) {
    return this.prisma.job.update({
      where: { id: params.jobId },
      data: {
        status: JobStatus.FAILED,
        finishedAt: new Date(),
        error: params.error,
        progress: params.progress,
      },
    });
  }

  async listJobs(params: ListJobsParams) {
    const { tenantId, type, status, limit = 20, cursor } = params;

    const where = {
      tenantId,
      ...(type ? { type } : {}),
      ...(status ? { status } : {}),
    };

    const jobs = await this.prisma.job.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      take: limit + 1,
      ...(cursor ? { skip: 1, cursor: { id: cursor } } : {}),
    });

    const hasNextPage = jobs.length > limit;
    return {
      data: jobs.slice(0, limit),
      nextCursor: hasNextPage ? jobs[limit].id : null,
    };
  }

  async getJob(params: GetJobParams) {
    const { id, tenantId } = params;
    return this.prisma.job.findFirstOrThrow({
      where: { id, tenantId },
    });
  }

  async scheduleRetry(params: ScheduleRetryParams) {
    return this.prisma.job.update({
      where: { id: params.jobId },
      data: {
        status: JobStatus.QUEUED,
        attempt: params.attempt,
        error: params.error,
        startedAt: null,
        finishedAt: null,
        progress: null,
      },
    });
  }

  async getQueueHealth(tenantId: string): Promise<QueueHealthSnapshot> {
    const [statusCountsRaw, dlqPending, dlqTotal, recentJobs] = await Promise.all([
      this.prisma.job.groupBy({
        by: ['status'],
        _count: { _all: true },
        where: { tenantId },
      }),
      this.prisma.deadLetterJob.count({ where: { tenantId, handled: false } }),
      this.prisma.deadLetterJob.count({ where: { tenantId } }),
      this.prisma.job.findMany({
        where: {
          tenantId,
          startedAt: { not: null },
        },
        select: {
          createdAt: true,
          startedAt: true,
        },
        orderBy: { createdAt: 'desc' },
        take: 100,
      }),
    ]);

    const statusCounts: Record<JobStatus, number> = {
      [JobStatus.QUEUED]: 0,
      [JobStatus.RUNNING]: 0,
      [JobStatus.SUCCESS]: 0,
      [JobStatus.FAILED]: 0,
    };

    for (const row of statusCountsRaw) {
      statusCounts[row.status] = row._count._all;
    }

    const averageQueueTimeMs =
      recentJobs.length > 0
        ? Math.round(
            recentJobs.reduce((sum, job) => {
              const started = job.startedAt?.getTime() ?? 0;
              return sum + Math.max(0, started - job.createdAt.getTime());
            }, 0) / recentJobs.length,
          )
        : null;

    return {
      statusCounts,
      dlq: {
        pending: dlqPending,
        total: dlqTotal,
      },
      averageQueueTimeMs,
      sampledJobs: recentJobs.length,
    };
  }
}
