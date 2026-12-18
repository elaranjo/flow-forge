import { z } from 'zod';

// Match Prisma enum
const ContactTypeEnum = z.enum(['B2B', 'B2C']);

export const CreateContactSchema = z.object({
  name: z.string().min(1, 'Contact name is required'),
  email: z.string().email().optional().or(z.literal('')),
  phone: z.string().optional(),
  position: z.string().optional(),
  type: ContactTypeEnum.default('B2C'),
  companyId: z.string().optional(),
});

export const UpdateContactSchema = CreateContactSchema.partial();

export type CreateContactDto = z.infer<typeof CreateContactSchema>;
export type UpdateContactDto = z.infer<typeof UpdateContactSchema>;
