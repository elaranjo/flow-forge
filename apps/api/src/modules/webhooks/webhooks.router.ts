import { createTRPCRouter, publicProcedure } from '../../trpc/trpc';

export const webhooksRouter = createTRPCRouter({
  health: publicProcedure.query(() => 'webhooks:healthy'),
});
