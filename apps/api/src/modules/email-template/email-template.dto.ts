import { z } from 'zod';

export const CreateEmailTemplateSchema = z.object({
  name: z.string().min(1, 'Name is required'),
  subject: z.string().min(1, 'Subject is required'),
  htmlBody: z.string().min(1, 'HTML body is required'),
  variables: z.array(z.string()).optional(),
});

export type CreateEmailTemplateInput = z.infer<typeof CreateEmailTemplateSchema>;

export const UpdateEmailTemplateSchema = z.object({
  id: z.string(),
  name: z.string().min(1, 'Name is required'),
  subject: z.string().min(1, 'Subject is required'),
  htmlBody: z.string().min(1, 'HTML body is required'),
  variables: z.array(z.string()).optional(),
});

export type UpdateEmailTemplateInput = z.infer<typeof UpdateEmailTemplateSchema>;

export const EmailTemplateIdSchema = z.object({
  id: z.string(),
});

export type EmailTemplateIdInput = z.infer<typeof EmailTemplateIdSchema>;
