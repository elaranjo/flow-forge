import { DealForecastCategory, DealStatus } from '@prisma/client';
import { z } from 'zod';

export const DealImportFieldSchema = z.enum([
  'title', 'value', 'currencyCode', 'status', 'expectedCloseAt', 'closedAt', 'ownerId',
  'pipelineStageId', 'leadId', 'companyId', 'contactId', 'forecastCategory',
]);

export const DealImportMappingSchema = z.record(z.string().min(1), DealImportFieldSchema).refine(
  (mapping) => Object.values(mapping).length === new Set(Object.values(mapping)).size,
  'Mapeie cada campo do CRM para no máximo uma coluna do arquivo.',
);

export const DealImportDecisionSchema = z.object({
  rowId: z.string().min(1),
  decision: z.enum(['CREATE', 'IGNORE', 'UPDATE']),
  targetDealId: z.string().optional(),
}).superRefine((decision, context) => {
  if (decision.decision === 'UPDATE' && !decision.targetDealId) {
    context.addIssue({ code: 'custom', path: ['targetDealId'], message: 'Escolha a oportunidade que será atualizada.' });
  }
  if (decision.decision !== 'UPDATE' && decision.targetDealId) {
    context.addIssue({ code: 'custom', path: ['targetDealId'], message: 'O destino só pode ser informado para atualização.' });
  }
});

export const ConfirmDealImportSchema = z.object({
  batchId: z.string().min(1),
  decisions: z.array(DealImportDecisionSchema),
});

export const RecordImportedCloseDateSchema = z.object({
  dealId: z.string().min(1),
  closeDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Informe a data no formato AAAA-MM-DD.'),
});

export type DealImportMapping = z.infer<typeof DealImportMappingSchema>;
export type ConfirmDealImportInput = z.infer<typeof ConfirmDealImportSchema>;
export type RecordImportedCloseDateInput = z.infer<typeof RecordImportedCloseDateSchema>;
export type DealImportStatus = DealStatus;
export type DealImportForecastCategory = DealForecastCategory;
