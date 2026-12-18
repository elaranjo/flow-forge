import { z } from 'zod';

const modelTypeEnum = z.enum([
  'GENERAL_PURPOSE',
  'CONDENSED',
  'CODE_SPECIALIST',
  'VISION',
  'REASONING',
]);

const modelSizeEnum = z.enum(['XS', 'S', 'M', 'L', 'XL']);

export const upsertModelMappingSchema = z.object({
  modelType: modelTypeEnum,
  modelSize: modelSizeEnum,
  provider: z.string().min(1).max(50),
  model: z.string().min(1).max(100),
  label: z.string().min(1).max(200),
  isDefault: z.boolean().optional(),
  enabled: z.boolean().optional(),
});

export const upsertCredentialSchema = z.object({
  provider: z.string().min(1).max(50),
  apiKey: z.string().min(1),
  baseUrl: z.string().url().optional().nullable(),
  isDefault: z.boolean().optional(),
  enabled: z.boolean().optional(),
});

export const resolveModelSchema = z.object({
  modelType: modelTypeEnum,
  modelSize: modelSizeEnum,
});

export const deleteByIdSchema = z.object({
  id: z.string().min(1),
});

export type UpsertModelMappingInput = z.infer<typeof upsertModelMappingSchema>;
export type UpsertCredentialInput = z.infer<typeof upsertCredentialSchema>;
export type ResolveModelInput = z.infer<typeof resolveModelSchema>;
export type DeleteByIdInput = z.infer<typeof deleteByIdSchema>;
