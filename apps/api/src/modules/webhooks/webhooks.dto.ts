import { z } from 'zod';

export const WebhookEventTypeSchema = z.enum(['lead.created', 'deal.updated', 'task.completed']);

export const WebhookSchema = z.object({
  id: z.string(),
  url: z.string().url(),
  eventTypes: z.array(WebhookEventTypeSchema).min(1),
  secret: z.string().min(10),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
});

export type Webhook = z.infer<typeof WebhookSchema>;

export const CreateWebhookSchema = WebhookSchema.omit({
  id: true,
  secret: true,
  createdAt: true,
  updatedAt: true,
}).extend({
  secret: z.string().min(10).optional(),
});

export type CreateWebhookInput = z.infer<typeof CreateWebhookSchema>;

export const UpdateWebhookSchema = CreateWebhookSchema.partial();

export type UpdateWebhookInput = z.infer<typeof UpdateWebhookSchema>;

export const WebhookIdSchema = z.object({
  id: z.string(),
});

export type WebhookIdInput = z.infer<typeof WebhookIdSchema>;

export const UpdateWebhookParamsSchema = z.object({
  id: z.string(),
  data: UpdateWebhookSchema,
});

export type UpdateWebhookParamsInput = z.infer<typeof UpdateWebhookParamsSchema>;

export const WebhookReceiveSchema = z.object({
  provider: z.string().min(1),
  eventType: z.string().min(1).optional(),
  payload: z.unknown().refine((value) => value !== undefined && value !== null, {
    message: 'payload is required',
  }),
});

export type WebhookReceiveInput = z.infer<typeof WebhookReceiveSchema>;
