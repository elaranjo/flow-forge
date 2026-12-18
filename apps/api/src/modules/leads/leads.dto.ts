import { LeadStatus } from '@prisma/client';
import { z } from 'zod';
import { DealCurrencySchema, DealMoneySchema } from '../deals/deals.dto';

export const LeadStatusSchema = z.nativeEnum(LeadStatus);

export const LeadSchema = z.object({
  id: z.string(),
  name: z.string().min(2),
  email: z.string().email().nullable().optional(),
  company: z.string().min(1).nullable().optional(),
  status: LeadStatusSchema,
  score: z.number().default(0),
  tenantId: z.string(),
  ownerId: z.string().nullable().optional(),
  createdAt: z.date(),
  updatedAt: z.date(),
});

export type Lead = z.infer<typeof LeadSchema>;

export const CreateLeadSchema = z.object({
  name: z.string().min(2),
  email: z.string().email().nullable().optional(),
  company: z.string().min(1).nullable().optional(),
  status: LeadStatusSchema.optional(),
  ownerId: z.string().nullable().optional(),
  tenantId: z.string().optional(),
});

export type CreateLeadInput = z.infer<typeof CreateLeadSchema>;

export const UpdateLeadSchema = CreateLeadSchema.omit({ tenantId: true }).partial();

export type UpdateLeadInput = z.infer<typeof UpdateLeadSchema>;

export const LeadIdSchema = z.object({
  id: z.string(),
});

export type LeadIdInput = z.infer<typeof LeadIdSchema>;

export const UpdateLeadParamsSchema = z.object({
  id: z.string(),
  data: UpdateLeadSchema,
});

export type UpdateLeadParamsInput = z.infer<typeof UpdateLeadParamsSchema>;

export const FilterLeadsSchema = z.object({
  status: z.nativeEnum(LeadStatus).optional(),
  ownerId: z.string().optional(),
  search: z.string().optional(),
  company: z.string().optional(),
  createdAfter: z.date().optional(),
  createdBefore: z.date().optional(),
  minScore: z.number().nonnegative().optional(),
  maxScore: z.number().nonnegative().optional(),
  limit: z.number().positive().default(50),
  offset: z.number().nonnegative().default(0),
});

export type FilterLeadsInput = z.infer<typeof FilterLeadsSchema>;

export const BulkUpdateLeadsSchema = z.object({
  ids: z.array(z.string()),
  data: UpdateLeadSchema.partial(),
});

export const LeadImportRequestSchema = z.object({
  sourceUrl: z.string().url(),
  replaceExisting: z.boolean().optional(),
});

export const ConfirmLeadImportSchema = z.object({
  batchId: z.string().min(1),
  decisions: z.array(z.object({
    rowId: z.string().min(1),
    decision: z.enum(['CREATE', 'IGNORE', 'UPDATE', 'MERGE']),
    sourceLeadId: z.string().optional(),
    targetLeadId: z.string().optional(),
    fieldChoices: z.partialRecord(z.enum(['name', 'email', 'company', 'status', 'score', 'ownerId', 'companyId', 'contactId']), z.enum(['SOURCE', 'TARGET'])).optional(),
    customFieldChoices: z.record(z.string().min(1), z.enum(['SOURCE', 'TARGET'])).optional(),
  })).min(1),
});

export type ConfirmLeadImportInput = z.infer<typeof ConfirmLeadImportSchema>;

export const MergeLeadsSchema = z.object({
  sourceLeadId: z.string().min(1),
  targetLeadId: z.string().min(1),
  fieldChoices: z.partialRecord(z.enum(['name', 'email', 'company', 'status', 'score', 'ownerId', 'companyId', 'contactId']), z.enum(['SOURCE', 'TARGET'])).optional(),
  customFieldChoices: z.record(z.string().min(1), z.enum(['SOURCE', 'TARGET'])).optional(),
});

export const LeadExportSchema = z.object({
  filters: z.object({
    status: z.nativeEnum(LeadStatus).optional(),
    ownerId: z.string().optional(),
    search: z.string().optional(),
    company: z.string().optional(),
    createdAfter: z.coerce.date().optional(),
    createdBefore: z.coerce.date().optional(),
    minScore: z.number().nonnegative().optional(),
    maxScore: z.number().nonnegative().optional(),
  }).default({}),
  fields: z.array(z.union([
    z.enum(['id', 'name', 'email', 'company', 'status', 'score', 'ownerId', 'companyId', 'contactId', 'createdAt', 'updatedAt']),
    z.string().regex(/^custom:[A-Za-z0-9_-]+$/),
  ])).min(1).max(50),
});

export type LeadImportRequestInput = z.infer<typeof LeadImportRequestSchema>;

export type BulkUpdateLeadsInput = z.infer<typeof BulkUpdateLeadsSchema>;

export const ConvertLeadToDealSchema = z.object({
  leadId: z.string(),
  title: z.string().min(1),
  value: DealMoneySchema.optional(),
  pipelineStageId: z.string().optional(),
  expectedCloseAt: z.coerce.date().nullable().optional(),
  currencyCode: DealCurrencySchema.optional(),
  forecastCategory: z.enum(['PIPELINE', 'BEST_CASE', 'COMMIT']).optional(),
});

export type ConvertLeadToDealInput = z.infer<typeof ConvertLeadToDealSchema>;
