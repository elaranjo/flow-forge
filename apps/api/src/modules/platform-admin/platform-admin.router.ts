import { z } from 'zod';
import { createTRPCRouter, protectedProcedure, requireRootRole } from '../../trpc/trpc';
import type { PlatformAdminService } from './platform-admin.service';
import {
  upsertCredentialSchema,
  deleteByIdSchema,
} from './platform-admin.dto';

export const createPlatformAdminRouter = (service: PlatformAdminService) =>
  createTRPCRouter({
    listProviderReadiness: protectedProcedure
      .use(requireRootRole)
      .query(async () => service.listProviderReadiness()),

    setProviderReadiness: protectedProcedure
      .use(requireRootRole)
      .input(z.object({
        provider: z.enum(['GMAIL', 'MICROSOFT_365', 'META_WHATSAPP', 'TWILIO_WHATSAPP']),
        environment: z.enum(['DEVELOPMENT', 'STAGING', 'PRODUCTION']),
        accepted: z.boolean(),
        acceptanceVersion: z.string().min(1).max(80).optional(),
        evidenceReference: z.string().min(1).max(500).optional(),
        authorizedScopes: z.array(z.string().min(1).max(200)).max(50).optional(),
        configurationVerified: z.boolean().optional(),
        connectionVerified: z.boolean().optional(),
        blockedReason: z.string().min(1).max(500).optional(),
      }))
      .mutation(async ({ ctx, input }) => {
        if (!ctx.user) throw new Error('Authenticated user is required');
        return service.setProviderReadiness({ ...input, actorUserId: ctx.user.id });
      }),

    listCredentials: protectedProcedure
      .use(requireRootRole)
      .query(async () => {
        return service.listCredentials();
      }),

    upsertCredential: protectedProcedure
      .use(requireRootRole)
      .input(upsertCredentialSchema)
      .mutation(async ({ input }) => {
        return service.upsertCredential(input);
      }),

    deleteCredential: protectedProcedure
      .use(requireRootRole)
      .input(deleteByIdSchema)
      .mutation(async ({ input }) => {
        return service.deleteCredential(input.id);
      }),
  });
