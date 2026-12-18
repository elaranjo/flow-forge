import { z } from 'zod';
import { crmProtectedProcedure, tenantGuard, t } from '../../trpc/trpc';
import { ContactsService } from './contacts.service';
import { CreateContactSchema, UpdateContactSchema } from './contacts.dto';

export const contactsRouter = (contactsService: ContactsService) =>
  t.router({
    list: crmProtectedProcedure.use(tenantGuard).query(async ({ ctx }) => {
      return contactsService.findAll(ctx.tenant.id);
    }),

    getById: crmProtectedProcedure.use(tenantGuard)
      .input(z.object({ id: z.string() }))
      .query(async ({ input, ctx }) => {
        return contactsService.findOne(input.id, ctx.tenant.id);
      }),

    create: crmProtectedProcedure.use(tenantGuard)
      .input(CreateContactSchema)
      .mutation(async ({ input, ctx }) => {
        return contactsService.create(input, ctx.tenant.id);
      }),

    update: crmProtectedProcedure.use(tenantGuard)
      .input(
        z.object({
          id: z.string(),
          data: UpdateContactSchema,
        }),
      )
      .mutation(async ({ input, ctx }) => {
        return contactsService.update(input.id, input.data, ctx.tenant.id);
      }),

    delete: crmProtectedProcedure.use(tenantGuard)
      .input(z.object({ id: z.string() }))
      .mutation(async ({ input, ctx }) => {
        return contactsService.delete(input.id, ctx.tenant.id);
      }),
  });
