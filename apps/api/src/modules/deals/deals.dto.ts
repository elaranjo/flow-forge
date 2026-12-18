import { DealCloseDateProvenance, DealStatus } from '@prisma/client';
import { z } from 'zod';

export const DealStatusSchema = z.nativeEnum(DealStatus);

export const DealMoneySchema = z.preprocess(
  (value) => typeof value === 'string'
    ? value
    : value && typeof value === 'object' && 'toString' in value
      ? String(value)
      : value,
  z.string().regex(/^\d{1,16}(?:\.\d{1,4})?$/, 'Deal value must be a non-negative decimal with up to 16 integer and four fractional digits'),
);

const DealMoneyInputSchema = z.string().regex(/^\d{1,16}(?:\.\d{1,4})?$/, 'Deal value must be sent as a decimal string');
const intlWithCurrencyList = Intl as typeof Intl & { supportedValuesOf?: (key: 'currency') => string[] };
const supportedCurrencyCodes = typeof intlWithCurrencyList.supportedValuesOf === 'function'
  ? new Set(intlWithCurrencyList.supportedValuesOf('currency'))
  : null;
export const IsoCurrencyCodeSchema = z.preprocess(
  (value) => typeof value === 'string' ? value.toUpperCase() : value,
  z.string().regex(/^[A-Z]{3}$/).refine((code) => supportedCurrencyCodes === null || supportedCurrencyCodes.has(code), 'Currency must be a supported ISO 4217 code'),
);
export const DealCurrencySchema = IsoCurrencyCodeSchema.nullable();

export const DealSchema = z.object({
  id: z.string(),
  title: z.string().min(2),
  // Prisma Decimal is normalized before transport so no money value crosses JSON as a float.
  value: DealMoneySchema,
  status: DealStatusSchema,
  tenantId: z.string(),
  ownerId: z.string().nullable().optional(),
  leadId: z.string().nullable().optional(),
  companyId: z.string().nullable().optional(),
  contactId: z.string().nullable().optional(),
  pipelineStageId: z.string().nullable().optional(),
  expectedCloseAt: z.date().nullable().optional(),
  closedAt: z.date().nullable().optional(),
  currencyCode: DealCurrencySchema.optional(),
  forecastCategory: z.enum(['PIPELINE', 'BEST_CASE', 'COMMIT']).optional(),
  importBatchId: z.string().nullable().optional(),
  closeDateProvenance: z.nativeEnum(DealCloseDateProvenance).optional(),
  createdAt: z.date(),
  updatedAt: z.date(),
});

export type Deal = z.infer<typeof DealSchema>;

export const CreateDealSchema = DealSchema.omit({
  id: true,
  createdAt: true,
  updatedAt: true,
  closedAt: true,
  importBatchId: true,
  closeDateProvenance: true,
  tenantId: true,
}).extend({
  value: DealMoneyInputSchema,
  tenantId: z.string().optional(),
  currencyCode: DealCurrencySchema.optional(),
  expectedCloseAt: z.coerce.date().nullable().optional(),
});

export type CreateDealInput = z.infer<typeof CreateDealSchema>;

export const UpdateDealSchema = CreateDealSchema.omit({ tenantId: true }).partial();

export type UpdateDealInput = z.infer<typeof UpdateDealSchema>;

export const DealIdSchema = z.object({
  id: z.string(),
});

export type DealIdInput = z.infer<typeof DealIdSchema>;

export const UpdateDealParamsSchema = z.object({
  id: z.string(),
  data: UpdateDealSchema,
});

export type UpdateDealParamsInput = z.infer<typeof UpdateDealParamsSchema>;

export const FilterDealsSchema = z.object({
  status: z.nativeEnum(DealStatus).optional(),
  ownerId: z.string().optional(),
  minValue: DealMoneyInputSchema.optional(),
  maxValue: DealMoneyInputSchema.optional(),
  pipelineStageId: z.string().optional(),
  leadId: z.string().optional(),
  companyId: z.string().optional(),
  contactId: z.string().optional(),
  search: z.string().optional(),
  createdAfter: z.date().optional(),
  createdBefore: z.date().optional(),
  limit: z.number().positive().default(50),
  offset: z.number().nonnegative().default(0),
});

export type FilterDealsInput = z.infer<typeof FilterDealsSchema>;

export const BulkUpdateDealsSchema = z.object({
  ids: z.array(z.string()).min(1),
  data: z.object({
    status: z.nativeEnum(DealStatus).optional(),
    ownerId: z.string().nullable().optional(),
    pipelineStageId: z.string().nullable().optional(),
  }),
});

export type BulkUpdateDealsInput = z.infer<typeof BulkUpdateDealsSchema>;

export const ConvertLeadToDealSchema = z.object({
  leadId: z.string(),
  title: z.string().min(2),
  value: DealMoneyInputSchema,
  pipelineStageId: z.string().optional(),
  expectedCloseAt: z.coerce.date().nullable().optional(),
  currencyCode: DealCurrencySchema.optional(),
  forecastCategory: z.enum(['PIPELINE', 'BEST_CASE', 'COMMIT']).optional(),
});

export type ConvertLeadToDealInput = z.infer<typeof ConvertLeadToDealSchema>;
