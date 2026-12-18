import { z } from 'zod';

// Custom Field Definition
export const CustomFieldTypeEnum = z.enum(['TEXT', 'NUMBER', 'DATE', 'BOOLEAN', 'SELECT', 'MULTISELECT']);
export const CustomFieldEntityTypeEnum = z.enum(['LEAD', 'DEAL', 'COMPANY']);

export const CreateCustomFieldDefinitionSchema = z.object({
  name: z.string().min(1, 'Name is required'),
  label: z.string().min(1, 'Label is required'),
  type: CustomFieldTypeEnum,
  entityType: CustomFieldEntityTypeEnum,
  options: z.array(z.string()).optional(), // For SELECT and MULTISELECT
  required: z.boolean().default(false),
  order: z.number().default(0),
});

export type CreateCustomFieldDefinitionInput = z.infer<typeof CreateCustomFieldDefinitionSchema>;

export const UpdateCustomFieldDefinitionSchema = z.object({
  id: z.string(),
  label: z.string().min(1, 'Label is required').optional(),
  options: z.array(z.string()).optional(),
  required: z.boolean().optional(),
  order: z.number().optional(),
});

export type UpdateCustomFieldDefinitionInput = z.infer<typeof UpdateCustomFieldDefinitionSchema>;

export const CustomFieldDefinitionIdSchema = z.object({
  id: z.string(),
});

export type CustomFieldDefinitionIdInput = z.infer<typeof CustomFieldDefinitionIdSchema>;

export const GetCustomFieldDefinitionsByEntitySchema = z.object({
  entityType: CustomFieldEntityTypeEnum,
});

export type GetCustomFieldDefinitionsByEntityInput = z.infer<typeof GetCustomFieldDefinitionsByEntitySchema>;

// Custom Field Value
export const SetCustomFieldValueSchema = z.object({
  customFieldDefinitionId: z.string(),
  entityId: z.string(),
  entityType: CustomFieldEntityTypeEnum,
  value: z.string(),
});

export type SetCustomFieldValueInput = z.infer<typeof SetCustomFieldValueSchema>;

export const GetCustomFieldValuesSchema = z.object({
  entityId: z.string(),
  entityType: CustomFieldEntityTypeEnum,
});

export type GetCustomFieldValuesInput = z.infer<typeof GetCustomFieldValuesSchema>;

export const DeleteCustomFieldValueSchema = z.object({
  customFieldDefinitionId: z.string(),
  entityId: z.string(),
  entityType: CustomFieldEntityTypeEnum,
});

export type DeleteCustomFieldValueInput = z.infer<typeof DeleteCustomFieldValueSchema>;
