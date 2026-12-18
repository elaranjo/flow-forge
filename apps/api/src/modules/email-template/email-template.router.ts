import { createTRPCRouter, protectedProcedure } from '../../trpc/trpc';
import {
  CreateEmailTemplateSchema,
  UpdateEmailTemplateSchema,
  EmailTemplateIdSchema,
} from './email-template.dto';
import type { EmailTemplateService } from './email-template.service';

export const createEmailTemplateRouter = (emailTemplateService: EmailTemplateService) =>
  createTRPCRouter({
    list: protectedProcedure.query(({ ctx }) =>
      emailTemplateService.list(ctx.tenant?.id ?? null),
    ),

    get: protectedProcedure
      .input(EmailTemplateIdSchema)
      .query(({ input, ctx }) =>
        emailTemplateService.get(input, ctx.tenant?.id ?? null),
      ),

    create: protectedProcedure
      .input(CreateEmailTemplateSchema)
      .mutation(({ input, ctx }) =>
        emailTemplateService.create(input, ctx.tenant?.id ?? null),
      ),

    update: protectedProcedure
      .input(UpdateEmailTemplateSchema)
      .mutation(({ input, ctx }) =>
        emailTemplateService.update(input, ctx.tenant?.id ?? null),
      ),

    remove: protectedProcedure
      .input(EmailTemplateIdSchema)
      .mutation(({ input, ctx }) =>
        emailTemplateService.remove(input, ctx.tenant?.id ?? null),
      ),
  });

export type EmailTemplateRouter = ReturnType<typeof createEmailTemplateRouter>;
