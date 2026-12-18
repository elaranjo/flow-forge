import { createTRPCRouter, crmProtectedProcedure, crmProcedure } from '../../trpc/trpc';
import { z } from 'zod';
import {
  CreatePipelineSchema,
  CreatePipelineStageSchema,
  PipelineStageIdSchema,
  UpdatePipelineStageParamsSchema,
} from './pipelines.dto';

import type { PipelinesService } from './pipelines.service';

export const createPipelinesRouter = (pipelinesService: PipelinesService) =>
  createTRPCRouter({
    // Pipeline operations
    listPipelines: crmProcedure.query(({ ctx }) => 
      pipelinesService.listPipelines(ctx.tenant?.id ?? null)
    ),
    createPipeline: crmProtectedProcedure
      .input(CreatePipelineSchema)
      .mutation(({ input, ctx }) => 
        pipelinesService.createPipeline(input, ctx.tenant?.id ?? null)
      ),
    
    // Pipeline stage operations
    listStages: crmProcedure
      .input(z.object({ pipelineId: z.string() }))
      .query(({ input }) => pipelinesService.listStages(input.pipelineId)),
    
    createStage: crmProtectedProcedure
      .input(CreatePipelineStageSchema)
      .mutation(({ input }) => pipelinesService.createStage(input)),
    
    updateStage: crmProtectedProcedure
      .input(UpdatePipelineStageParamsSchema)
      .mutation(({ input }) => pipelinesService.updateStage(input)),
    
    removeStage: crmProtectedProcedure
      .input(PipelineStageIdSchema)
      .mutation(({ input }) => pipelinesService.removeStage(input)),
    
    reorderStages: crmProtectedProcedure
      .input(z.object({ pipelineId: z.string(), stageIds: z.array(z.string()) }))
      .mutation(({ input }) => pipelinesService.reorderStages(input.pipelineId, input.stageIds)),
    
    // Legacy endpoint for backward compatibility - returns first pipeline's stages
    list: crmProcedure.query(async ({ ctx }) => {
      const pipelines = await pipelinesService.listPipelines(ctx.tenant?.id ?? null);
      if (pipelines.length === 0) return [];
      return pipelinesService.listStages(pipelines[0].id);
    }),
  });
