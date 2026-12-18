import { z } from 'zod';

// Match Prisma enum
const ActivityEntityTypeEnum = z.enum([
  'USER',
  'LEAD',
  'DEAL',
  'TASK',
  'WEBHOOK',
  'COMPANY',
  'CONTACT',
]);

export const CreateActivityLogSchema = z.object({
  entityType: ActivityEntityTypeEnum,
  entityId: z.string(),
  action: z.string(),
  metadata: z.record(z.string(), z.any()).optional(),
  userId: z.string().optional(),
});

export const GetActivityLogsSchema = z.object({
  entityType: ActivityEntityTypeEnum.optional(),
  entityId: z.string().optional(),
  userId: z.string().optional(),
  limit: z.number().min(1).max(100).default(50),
  offset: z.number().min(0).default(0),
});

export type CreateActivityLogDto = z.infer<typeof CreateActivityLogSchema>;
export type GetActivityLogsDto = z.infer<typeof GetActivityLogsSchema>;
