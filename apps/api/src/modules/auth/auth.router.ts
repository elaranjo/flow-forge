import { createTRPCRouter, publicProcedure } from '../../trpc/trpc';

export const authRouter = createTRPCRouter({
  health: publicProcedure.query(() => 'ok'),
});
