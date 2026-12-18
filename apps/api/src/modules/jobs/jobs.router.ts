import { JobStatus } from '@prisma/client';
import { z } from 'zod';
import { createTRPCRouter, crmProtectedProcedure } from '../../trpc/trpc';
import type { JobsService } from './jobs.service';
import type { LeadImportService } from '../leads/leads.import.service';
import { LeadImportRequestSchema } from '../leads/leads.dto';

const JobListInputSchema = z
  .object({
    type: z.string().optional(),
    status: z.nativeEnum(JobStatus).optional(),
    limit: z.number().int().positive().max(100).optional(),
    cursor: z.string().optional(),
  })
  .default({});

const JobIdSchema = z.object({
  id: z.string(),
});

const JobRetrySchema = z.object({
  id: z.string(),
});

export const createJobsRouter = (jobsService: JobsService, leadImportService: LeadImportService) =>
  createTRPCRouter({
    health: crmProtectedProcedure.query(async ({ ctx }) => {
      const tenantId = ctx.tenant?.id;
      if (!tenantId) {
        throw new Error('Tenant id required');
      }

      return jobsService.getQueueHealth(tenantId);
    }),
    list: crmProtectedProcedure.input(JobListInputSchema).query(({ input, ctx }) => {
      const tenantId = ctx.tenant?.id;
      if (!tenantId) {
        throw new Error('Tenant id required');
      }

      return jobsService.listJobs({
        tenantId,
        type: input.type,
        status: input.status,
        limit: input.limit,
        cursor: input.cursor,
      });
    }),
    get: crmProtectedProcedure.input(JobIdSchema).query(({ input, ctx }) => {
      const tenantId = ctx.tenant?.id;
      if (!tenantId) {
        throw new Error('Tenant id required');
      }

      return jobsService.getJob({
        id: input.id,
        tenantId,
      });
    }),
    retry: crmProtectedProcedure.input(JobRetrySchema).mutation(async ({ input, ctx }) => {
      const tenantId = ctx.tenant?.id;
      if (!tenantId) {
        throw new Error('Tenant id required');
      }

      const job = await jobsService.getJob({ id: input.id, tenantId });

      switch (job.type) {
        case 'lead_import': {
          const payload = LeadImportRequestSchema.parse(job.payload ?? {});
          await leadImportService.requestImport(payload);
          return { status: 'queued' };
        }
        default:
          throw new Error(`Retry is not supported for job type ${job.type}`);
      }
    }),
  });

export type JobsRouter = ReturnType<typeof createJobsRouter>;
