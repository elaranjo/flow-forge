import { z } from 'zod';

// Schema para filtros de período
export const DashboardPeriodSchema = z.object({
  startDate: z.string().datetime().optional(),
  endDate: z.string().datetime().optional(),
});

export type DashboardPeriodInput = z.infer<typeof DashboardPeriodSchema>;

// Schema de resposta de métricas
export const DashboardMetricsSchema = z.object({
  leads: z.object({
    total: z.number(),
    new: z.number(),
    converted: z.number(),
    conversionRate: z.number(),
  }),
  deals: z.object({
    total: z.number(),
    won: z.number(),
    lost: z.number(),
    inProgress: z.number(),
    totalValue: z.string().nullable(),
    wonValue: z.string().nullable(),
    currencyCode: z.string().nullable(),
    revenueByCurrency: z.array(z.object({ currencyCode: z.string().nullable(), totalValue: z.string().nullable(), wonValue: z.string().nullable(), count: z.number() })),
  }),
  companies: z.object({
    total: z.number(),
    active: z.number(),
  }),
  contacts: z.object({
    total: z.number(),
  }),
  activities: z.object({
    total: z.number(),
    completed: z.number(),
    pending: z.number(),
  }),
  tasks: z.object({
    total: z.number(),
    completed: z.number(),
    overdue: z.number(),
    pending: z.number(),
  }),
  conversations: z.object({
    totalActive: z.number(),
    withBot: z.number(),
    withHuman: z.number(),
    waitingForResponse: z.number(),
    newToday: z.number(),
  }),
});

export type DashboardMetrics = z.infer<typeof DashboardMetricsSchema>;

// Schema para atividades recentes
export const RecentActivitySchema = z.object({
  id: z.string(),
  type: z.string(),
  description: z.string(),
  createdAt: z.date(),
  user: z.object({
    id: z.string(),
    name: z.string().nullable(),
    email: z.string(),
  }).nullable(),
  lead: z.object({
    id: z.string(),
    name: z.string(),
  }).nullable(),
  deal: z.object({
    id: z.string(),
    title: z.string(),
  }).nullable(),
});

export type RecentActivity = z.infer<typeof RecentActivitySchema>;
