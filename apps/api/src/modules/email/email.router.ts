import { createTRPCRouter, crmProtectedProcedure, crmProcedure } from '../../trpc/trpc';
import { z } from 'zod';
import { SendEmailSchema } from './email.dto';
import type { EmailService } from './email.service';

export const createEmailRouter = (emailService: EmailService) =>
  createTRPCRouter({
    send: crmProtectedProcedure
      .input(SendEmailSchema)
      .mutation(({ input, ctx }) =>
        emailService.sendEmail(input, ctx.tenant?.id ?? null, ctx.user?.id),
      ),

    getByLead: crmProcedure
      .input(z.object({ leadId: z.string() }))
      .query(({ input, ctx }) =>
        emailService.getEmailsByLead(input.leadId, ctx.tenant?.id ?? null),
      ),

    getByDeal: crmProcedure
      .input(z.object({ dealId: z.string() }))
      .query(({ input, ctx }) =>
        emailService.getEmailsByDeal(input.dealId, ctx.tenant?.id ?? null),
      ),

    markAsOpened: crmProtectedProcedure
      .input(z.object({ emailId: z.string() }))
      .mutation(({ input, ctx }) =>
        emailService.markAsOpened(input.emailId, ctx.tenant?.id ?? null),
      ),

    markAsClicked: crmProtectedProcedure
      .input(z.object({ emailId: z.string() }))
      .mutation(({ input, ctx }) =>
        emailService.markAsClicked(input.emailId, ctx.tenant?.id ?? null),
      ),

    getStats: crmProcedure.query(({ ctx }) => {
      if (!ctx.tenant?.id) throw new Error('Tenant ID required');
      return emailService.getEmailStats(ctx.tenant.id);
    }),
  });

export type EmailRouter = ReturnType<typeof createEmailRouter>;
