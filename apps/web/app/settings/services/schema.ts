import { z } from 'zod';

export const newServiceSchema = z.object({
  name: z.string().min(1, 'Name is required'),
  duration: z.coerce.number().min(1, 'Duration is required'),
});

export type NewServiceValues = z.infer<typeof newServiceSchema>;
