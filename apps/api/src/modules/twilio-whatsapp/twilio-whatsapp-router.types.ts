import { z } from 'zod';

export const TwilioWhatsAppConfigOutputSchema = z.object({
  id: z.string(),
  accountSid: z.string(),
  authToken: z.string(),
  fromNumber: z.string(),
  webhookUrl: z.string().nullable(),
  active: z.boolean(),
  createdAt: z.date(),
  updatedAt: z.date(),
});

export const SaveTwilioWhatsAppConfigInputSchema = z.object({
  accountSid: z.string().optional(),
  authToken: z.string().optional(),
  fromNumber: z.string().min(1, 'From number is required'),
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
  messageSid: z.string().optional(),
  message: z.string(),
});

export type TwilioWhatsAppConfigOutput = z.infer<typeof TwilioWhatsAppConfigOutputSchema>;
export type SaveTwilioWhatsAppConfigInput = z.infer<typeof SaveTwilioWhatsAppConfigInputSchema>;
export type WebhookOperationOutput = z.infer<typeof WebhookOperationOutputSchema>;
export type SendTestMessageInput = z.infer<typeof SendTestMessageInputSchema>;
export type SendTestMessageOutput = z.infer<typeof SendTestMessageOutputSchema>;
