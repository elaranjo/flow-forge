import { z } from 'zod';

export const SendEmailSchema = z.object({
  to: z.string().email(),
  subject: z.string().min(1),
  body: z.string().min(1),
  leadId: z.string().optional(),
  dealId: z.string().optional(),
  cc: z.array(z.string().email()).optional(),
  bcc: z.array(z.string().email()).optional(),
});

export type SendEmailInput = z.infer<typeof SendEmailSchema>;

export const EmailStatusSchema = z.enum(['QUEUED', 'SENT', 'FAILED', 'OPENED', 'CLICKED']);

export type EmailStatus = z.infer<typeof EmailStatusSchema>;

export const EmailSchema = z.object({
  id: z.string(),
  to: z.string().email(),
  subject: z.string(),
  body: z.string(),
  status: EmailStatusSchema,
  leadId: z.string().nullable().optional(),
  dealId: z.string().nullable().optional(),
  tenantId: z.string(),
  sentBy: z.string().nullable().optional(),
  sentAt: z.date(),
  openedAt: z.date().nullable().optional(),
  clickedAt: z.date().nullable().optional(),
  createdAt: z.date(),
  updatedAt: z.date(),
});

export type Email = z.infer<typeof EmailSchema>;
