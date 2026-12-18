import { z } from 'zod';

/**
 * Schema de validação para obter configuração do Telegram
 */
export const GetTelegramConfigInputSchema = z.object({});

/**
 * Schema de saída para configuração do Telegram
 */
export const TelegramConfigOutputSchema = z.object({
  id: z.string(),
  botToken: z.string(),
  webhookUrl: z.string().nullable(),
  active: z.boolean(),
  createdAt: z.date(),
  updatedAt: z.date(),
});

/**
 * Schema de validação para salvar configuração do Telegram
 */
export const SaveTelegramConfigInputSchema = z.object({
  botToken: z.string().min(1, 'Bot token is required'),
});

/**
 * Schema de validação para ativar webhook
 */
export const ActivateWebhookInputSchema = z.object({});

/**
 * Schema de validação para desativar webhook
 */
export const DeactivateWebhookInputSchema = z.object({});

/**
 * Schema de validação para ativar webhook via CLI/script
 */
export const ActivateWebhookCliInputSchema = z.object({
  tenantId: z.string().min(1, 'Tenant ID is required'),
  secret: z.string().min(1, 'Secret is required'),
});

/**
 * Schema de saída para operações de webhook
 */
export const WebhookOperationOutputSchema = z.object({
  success: z.boolean(),
  webhookUrl: z.string().nullable(),
  message: z.string(),
});

// Tipos TypeScript inferidos dos schemas
export type GetTelegramConfigInput = z.infer<typeof GetTelegramConfigInputSchema>;
export type TelegramConfigOutput = z.infer<typeof TelegramConfigOutputSchema>;
export type SaveTelegramConfigInput = z.infer<typeof SaveTelegramConfigInputSchema>;
export type ActivateWebhookInput = z.infer<typeof ActivateWebhookInputSchema>;
export type DeactivateWebhookInput = z.infer<typeof DeactivateWebhookInputSchema>;
export type WebhookOperationOutput = z.infer<typeof WebhookOperationOutputSchema>;
export type ActivateWebhookCliInput = z.infer<typeof ActivateWebhookCliInputSchema>;
