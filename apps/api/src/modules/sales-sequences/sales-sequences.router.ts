import { z } from 'zod';
import { createTRPCRouter, protectedProcedure, tenantGuard } from '../../trpc/trpc';
import type { PrismaService } from '../../prisma/prisma.service';
import { EmailMailboxService } from '../email-mailbox/email-mailbox.service';
import { SalesSequencesService } from './sales-sequences.service';
import { TemporalOutboxService } from '../temporal-outbox/temporal-outbox.service';

const stepSchema = z.object({ id: z.string().min(1), delayMinutes: z.number().int().min(0).max(525600), subject: z.string().min(1).max(998), body: z.string().min(1) });
const serviceFor = (ctx: any) => {
  const prisma = ctx.prisma as PrismaService;
  return new SalesSequencesService(prisma, new EmailMailboxService(prisma), new TemporalOutboxService(prisma));
};

export const salesSequencesRouter = createTRPCRouter({
  list: protectedProcedure.use(tenantGuard).query(({ ctx }) => {
    if (!ctx.tenant) throw new Error('Tenant not found');
    return serviceFor(ctx).list(ctx.tenant.id);
  }),
  create: protectedProcedure.use(tenantGuard)
    .input(z.object({ name: z.string().min(1).max(120), description: z.string().max(1000).optional(), triggerEvent: z.enum(['MANUAL', 'LEAD_CREATED', 'DEAL_CREATED']).default('MANUAL'), steps: z.array(stepSchema).min(1).max(20) }))
    .mutation(({ ctx, input }) => {
      if (!ctx.tenant || !ctx.user) throw new Error('Tenant and user are required');
      return serviceFor(ctx).create({ tenantId: ctx.tenant.id, userId: ctx.user.id, name: input.name, description: input.description, definition: { trigger: { event: input.triggerEvent }, steps: input.steps } });
    }),
  setStatus: protectedProcedure.use(tenantGuard)
    .input(z.object({ sequenceId: z.string(), status: z.enum(['ACTIVE', 'PAUSED', 'ARCHIVED']) }))
    .mutation(({ ctx, input }) => {
      if (!ctx.tenant) throw new Error('Tenant not found');
      return serviceFor(ctx).updateStatus({ tenantId: ctx.tenant.id, ...input });
    }),
  enroll: protectedProcedure.use(tenantGuard)
    .input(z.object({ sequenceId: z.string(), mailboxId: z.string(), idempotencyKey: z.string().min(8).max(160), leadId: z.string().optional(), dealId: z.string().optional(), conversationId: z.string().optional() }))
    .mutation(({ ctx, input }) => {
      if (!ctx.tenant || !ctx.user) throw new Error('Tenant and user are required');
      return serviceFor(ctx).enroll({ tenantId: ctx.tenant.id, userId: ctx.user.id, ...input });
    }),
});
