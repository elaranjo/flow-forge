import { z } from 'zod';

export const WhatsAppConfigOutputSchema = z.object({
  id: z.string(),
  accessToken: z.string(),
  phoneNumberId: z.string(),
  businessAccountId: z.string().nullable(),
  webhookUrl: z.string().nullable(),
  active: z.boolean(),
  createdAt: z.date(),
  updatedAt: z.date(),
});

export const SaveWhatsAppConfigInputSchema = z.object({
  accessToken: z.string().min(1, 'Access token is required'),
  phoneNumberId: z.string().min(1, 'Phone number ID is required'),
  businessAccountId: z.string().optional(),
});

export const WebhookOperationOutputSchema = z.object({
  success: z.boolean(),
  webhookUrl: z.string().nullable(),
  message: z.string(),
});

export const SendTestMessageInputSchema = z.object({
  to: z.string().min(1, 'Recipient phone number is required'),
  text: z.string().min(1, 'Message text is required'),
});

export const SendTestMessageOutputSchema = z.object({
  success: z.boolean(),
  messageId: z.string().optional(),
  message: z.string(),
});

export const ActivateWebhookCliInputSchema = z.object({
  tenantId: z.string().min(1, 'Tenant ID is required'),
  secret: z.string().min(1, 'Secret is required'),
});

export type WhatsAppConfigOutput = z.infer<typeof WhatsAppConfigOutputSchema>;
export type SaveWhatsAppConfigInput = z.infer<typeof SaveWhatsAppConfigInputSchema>;
export type WebhookOperationOutput = z.infer<typeof WebhookOperationOutputSchema>;
export type SendTestMessageInput = z.infer<typeof SendTestMessageInputSchema>;
export type SendTestMessageOutput = z.infer<typeof SendTestMessageOutputSchema>;
export type ActivateWebhookCliInput = z.infer<typeof ActivateWebhookCliInputSchema>;
