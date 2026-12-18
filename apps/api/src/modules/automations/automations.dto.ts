import { z } from 'zod';

export const AutomationTriggerSchema = z.enum([
  'DEAL_CREATED',
  'DEAL_STATUS_CHANGED',
  'DEAL_VALUE_CHANGED',
  'LEAD_CONVERTED',
  'LEAD_STATUS_CHANGED',
  'DEAL_OWNER_CHANGED',
]);

export type AutomationTrigger = z.infer<typeof AutomationTriggerSchema>;

export const AutomationActionSchema = z.enum([
  'MOVE_TO_STAGE',
  'CHANGE_STATUS',
  'ASSIGN_OWNER',
  'SEND_NOTIFICATION',
  'CREATE_TASK',
]);

export type AutomationAction = z.infer<typeof AutomationActionSchema>;

export const CreateAutomationSchema = z.object({
  name: z.string().min(1),
  description: z.string().optional(),
  trigger: AutomationTriggerSchema,
  conditions: z.record(z.string(), z.any()).optional(),
  action: AutomationActionSchema,
  actionData: z.record(z.string(), z.any()),
  enabled: z.boolean().default(true),
});

export type CreateAutomationInput = z.infer<typeof CreateAutomationSchema>;

export const AutomationSchema = z.object({
  id: z.string(),
  name: z.string(),
  description: z.string().nullable().optional(),
  trigger: z.string(),
  conditions: z.record(z.string(), z.any()).nullable().optional(),
  action: z.string(),
  actionData: z.record(z.string(), z.any()),
  enabled: z.boolean(),
  tenantId: z.string(),
  createdAt: z.date(),
  updatedAt: z.date(),
});

export type Automation = z.infer<typeof AutomationSchema>;

export const UpdateAutomationSchema = CreateAutomationSchema.partial();

export type UpdateAutomationInput = z.infer<typeof UpdateAutomationSchema>;
