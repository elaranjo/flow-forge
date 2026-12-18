import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import {
  CreatePipelineSchema,
  CreatePipelineStageSchema,
  PipelineSchema,
  PipelineStageIdSchema,
  PipelineStageSchema,
  UpdatePipelineStageParamsSchema,
} from './pipelines.dto';
import type {
  CreatePipelineInput,
  CreatePipelineStageInput,
  Pipeline,
  PipelineStage,
  PipelineStageIdInput,
  UpdatePipelineStageParamsInput,
} from './pipelines.dto';

@Injectable()
export class PipelinesService {
  constructor(private readonly prisma: PrismaService) {}

  async listPipelines(tenantId?: string | null): Promise<Pipeline[]> {
    const where = tenantId ? { tenantId } : {};
    const pipelines = await this.prisma.pipeline.findMany({
      where,
      orderBy: { createdAt: 'asc' },
    });
    return pipelines.map((p) => PipelineSchema.parse(p));
  }

  async listStages(pipelineId: string): Promise<PipelineStage[]> {
    const stages = await this.prisma.pipelineStage.findMany({
      where: { pipelineId },
      orderBy: { order: 'asc' },
    });
    return stages.map((stage) => PipelineStageSchema.parse(stage));
  }

  async createPipeline(
    data: CreatePipelineInput,
    tenantId?: string | null,
  ): Promise<Pipeline> {
    const parsed = CreatePipelineSchema.parse(data);
    const resolvedTenantId = parsed.tenantId ?? tenantId;

    if (!resolvedTenantId) {
      throw new Error('Tenant id is required to create a pipeline.');
    }

    const created = await this.prisma.pipeline.create({
      data: {
        name: parsed.name,
        tenantId: resolvedTenantId,
        isDefault: false,
      },
    });
    return PipelineSchema.parse(created);
  }

  async createStage(
    data: CreatePipelineStageInput,
  ): Promise<PipelineStage> {
    const parsed = CreatePipelineStageSchema.parse(data);

    const created = await this.prisma.pipelineStage.create({
      data: { ...parsed, winProbabilityConfigured: parsed.winProbability !== undefined },
    });
    return PipelineStageSchema.parse(created);
  }

  async updateStage(
    params: UpdatePipelineStageParamsInput,
  ): Promise<PipelineStage> {
    const parsed = UpdatePipelineStageParamsSchema.parse(params);
    const { id, data } = parsed;

    const updated = await this.prisma.pipelineStage.update({
      where: { id },
      data: { ...data, ...(data.winProbability !== undefined ? { winProbabilityConfigured: true } : {}) },
    });

    return PipelineStageSchema.parse(updated);
  }

  async removeStage(
    params: PipelineStageIdInput,
  ): Promise<PipelineStage> {
    const { id } = PipelineStageIdSchema.parse(params);

    const removed = await this.prisma.pipelineStage.delete({ where: { id } });
    return PipelineStageSchema.parse(removed);
  }

  async reorderStages(
    pipelineId: string,
    stageIds: string[],
  ): Promise<PipelineStage[]> {
    const updates = stageIds.map((id, index) =>
      this.prisma.pipelineStage.update({
        where: { id },
        data: { order: index },
      }),
    );

    await this.prisma.$transaction(updates);

    return this.listStages(pipelineId);
  }
}
