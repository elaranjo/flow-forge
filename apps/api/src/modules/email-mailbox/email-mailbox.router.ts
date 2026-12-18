import { z } from 'zod';
import { createTRPCRouter, protectedProcedure, tenantGuard } from '../../trpc/trpc';
import { EmailMailboxService } from './email-mailbox.service';
import type { PrismaService } from '../../prisma/prisma.service';

export const emailMailboxRouter = createTRPCRouter({
  localSandboxAvailability: protectedProcedure.use(tenantGuard).query(({ ctx }) => {
    if (!ctx.tenant || !ctx.user) throw new Error('Tenant and user are required');
    return new EmailMailboxService(ctx.prisma as unknown as PrismaService).localSandboxAvailability();
  }),
  createLocalMailbox: protectedProcedure.use(tenantGuard).mutation(({ ctx }) => {
    if (!ctx.tenant || !ctx.user) throw new Error('Tenant and user are required');
    return new EmailMailboxService(ctx.prisma as unknown as PrismaService).createLocalMailbox({ tenantId: ctx.tenant.id, userId: ctx.user.id });
  }),
  list: protectedProcedure.use(tenantGuard).query(({ ctx }) => {
    if (!ctx.tenant || !ctx.user) throw new Error('Tenant and user are required');
    return new EmailMailboxService(ctx.prisma as unknown as PrismaService).listForUser({ tenantId: ctx.tenant.id, userId: ctx.user.id });
  }),
  createAuthorizationUrl: protectedProcedure.use(tenantGuard)
    .input(z.object({ provider: z.enum(['GOOGLE', 'MICROSOFT']) }))
    .mutation(({ ctx, input }) => {
      if (!ctx.tenant || !ctx.user) throw new Error('Tenant and user are required');
      return new EmailMailboxService(ctx.prisma as unknown as PrismaService).createAuthorizationUrl({ tenantId: ctx.tenant.id, userId: ctx.user.id, provider: input.provider });
    }),
  disconnect: protectedProcedure.use(tenantGuard)
    .input(z.object({ mailboxId: z.string() }))
    .mutation(async ({ ctx, input }) => {
      if (!ctx.tenant || !ctx.user) throw new Error('Tenant and user are required');
      await new EmailMailboxService(ctx.prisma as unknown as PrismaService).disconnect({ tenantId: ctx.tenant.id, userId: ctx.user.id, mailboxId: input.mailboxId });
      return { ok: true };
    }),
  syncNow: protectedProcedure.use(tenantGuard)
    .input(z.object({ mailboxId: z.string() }))
    .mutation(({ ctx, input }) => {
      if (!ctx.tenant || !ctx.user) throw new Error('Tenant and user are required');
      return new EmailMailboxService(ctx.prisma as unknown as PrismaService).syncMailbox({ tenantId: ctx.tenant.id, userId: ctx.user.id, mailboxId: input.mailboxId });
    }),
  send: protectedProcedure.use(tenantGuard)
    .input(z.object({ mailboxId: z.string(), to: z.string().email(), subject: z.string().min(1).max(998), textBody: z.string().min(1), leadId: z.string().optional(), dealId: z.string().optional(), idempotencyKey: z.string().optional() }))
    .mutation(({ ctx, input }) => {
      if (!ctx.tenant || !ctx.user) throw new Error('Tenant and user are required');
      return new EmailMailboxService(ctx.prisma as unknown as PrismaService).send({ tenantId: ctx.tenant.id, userId: ctx.user.id, ...input });
    }),
  injectLocalReceived: protectedProcedure.use(tenantGuard)
    .input(z.object({ mailboxId: z.string(), fromEmail: z.string().email(), subject: z.string().min(1).max(998), textBody: z.string().min(1).max(100_000), idempotencyKey: z.string().min(1).max(128), threadKey: z.string().max(128).optional() }))
    .mutation(({ ctx, input }) => {
      if (!ctx.tenant || !ctx.user) throw new Error('Tenant and user are required');
      return new EmailMailboxService(ctx.prisma as unknown as PrismaService).injectLocalReceived({ tenantId: ctx.tenant.id, userId: ctx.user.id, ...input });
    }),
  threads: protectedProcedure.use(tenantGuard)
    .input(z.object({ mailboxId: z.string() }))
    .query(({ ctx, input }) => {
      if (!ctx.tenant || !ctx.user) throw new Error('Tenant and user are required');
      return new EmailMailboxService(ctx.prisma as unknown as PrismaService).listThreads({ tenantId: ctx.tenant.id, userId: ctx.user.id, mailboxId: input.mailboxId });
    }),
  threadsForLead: protectedProcedure.use(tenantGuard)
    .input(z.object({ leadId: z.string() }))
    .query(({ ctx, input }) => {
      if (!ctx.tenant || !ctx.user) throw new Error('Tenant and user are required');
      return new EmailMailboxService(ctx.prisma as unknown as PrismaService).listThreadsForLead({ tenantId: ctx.tenant.id, userId: ctx.user.id, leadId: input.leadId });
    }),
  associateThread: protectedProcedure.use(tenantGuard)
    .input(z.object({ mailboxId: z.string(), threadId: z.string(), contactId: z.string().nullable().optional(), leadId: z.string().nullable().optional(), dealId: z.string().nullable().optional() }))
    .mutation(async ({ ctx, input }) => {
      if (!ctx.tenant || !ctx.user) throw new Error('Tenant and user are required');
      await new EmailMailboxService(ctx.prisma as unknown as PrismaService).associateThread({ tenantId: ctx.tenant.id, userId: ctx.user.id, ...input });
      return { ok: true };
    }),
});
