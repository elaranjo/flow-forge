import { z } from 'zod';

export const PipelineSchema = z.object({
  id: z.string(),
  name: z.string().min(1),
  tenantId: z.string(),
  isDefault: z.boolean().default(false),
  createdAt: z.date(),
  updatedAt: z.date(),
});

export type Pipeline = z.infer<typeof PipelineSchema>;

export const PipelineStageSchema = z.object({
  id: z.string(),
  name: z.string().min(1),
  order: z.number().int().nonnegative(),
  pipelineId: z.string(),
  winProbability: z.preprocess((value) => value == null ? '0' : String(value), z.string().regex(/^\d(?:\.\d{1,4})?$/)),
  winProbabilityConfigured: z.boolean().default(false),
  agingThresholdDays: z.number().int().positive().nullable().optional(),
  createdAt: z.date(),
  updatedAt: z.date(),
});

export type PipelineStage = z.infer<typeof PipelineStageSchema>;

export const CreatePipelineSchema = z.object({
  name: z.string().min(1),
  tenantId: z.string().optional(),
});

export type CreatePipelineInput = z.infer<typeof CreatePipelineSchema>;

export const CreatePipelineStageSchema = z.object({
  name: z.string().min(1),
  order: z.number().int().nonnegative(),
  pipelineId: z.string(),
  winProbability: z.number().min(0).max(1).optional(),
  agingThresholdDays: z.number().int().positive().nullable().optional(),
});

export type CreatePipelineStageInput = z.infer<typeof CreatePipelineStageSchema>;

export const UpdatePipelineStageSchema = CreatePipelineStageSchema.omit({ pipelineId: true }).partial();

export type UpdatePipelineStageInput = z.infer<typeof UpdatePipelineStageSchema>;

export const PipelineIdSchema = z.object({
  id: z.string(),
});

export type PipelineIdInput = z.infer<typeof PipelineIdSchema>;

export const PipelineStageIdSchema = z.object({
  id: z.string(),
});

export type PipelineStageIdInput = z.infer<typeof PipelineStageIdSchema>;

export const UpdatePipelineStageParamsSchema = z.object({
  id: z.string(),
  data: UpdatePipelineStageSchema,
});

export type UpdatePipelineStageParamsInput = z.infer<
  typeof UpdatePipelineStageParamsSchema
>;
