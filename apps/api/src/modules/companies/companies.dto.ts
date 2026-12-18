import { z } from 'zod';
import type { Locale } from '../../utils/i18n';

const messages = {
  nameRequired: {
    en: 'Company name is required',
    pt: 'Nome da empresa é obrigatório',
  },
};

const message = (key: keyof typeof messages, locale: Locale) => messages[key][locale] ?? messages[key].en;
export const CreateCompanySchema = z.object({
  name: z.string().min(1, 'Company name is required'),
  website: z.string().url().optional().or(z.literal('')),
  industry: z.string().optional(),
  size: z.string().optional(),
});

export const createCompanySchema = (locale: Locale) =>
  z.object({
    name: z.string().min(1, message('nameRequired', locale)),
    website: z.string().url().optional().or(z.literal('')),
    industry: z.string().optional(),
    size: z.string().optional(),
  });

export const updateCompanySchema = (locale: Locale) => createCompanySchema(locale).partial();

export type CreateCompanyDto = z.infer<ReturnType<typeof createCompanySchema>>;
export type UpdateCompanyDto = z.infer<ReturnType<typeof updateCompanySchema>>;
