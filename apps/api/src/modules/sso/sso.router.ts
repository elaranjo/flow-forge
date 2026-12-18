import { z } from 'zod';
import { createTRPCRouter, protectedProcedure } from '../../trpc/trpc';
import type { SSOService } from './sso.service';

const CreateSSOProviderSchema = z.object({
  provider: z.enum(['SAML', 'OAUTH2', 'OIDC', 'GOOGLE', 'AZURE_AD', 'OKTA']),
  name: z.string(),
  enabled: z.boolean().optional(),
  entryPoint: z.string().optional(),
  issuer: z.string().optional(),
  cert: z.string().optional(),
  clientId: z.string().optional(),
  clientSecret: z.string().optional(),
  authorizationURL: z.string().optional(),
  tokenURL: z.string().optional(),
  jitEnabled: z.boolean().optional(),
  defaultRole: z.enum(['ROOT', 'ADMIN', 'MANAGER', 'MEMBER']).optional(),
  roleMapping: z.record(z.string(), z.string()).optional(),
});

const UpdateSSOProviderSchema = z.object({
  providerId: z.string(),
  name: z.string().optional(),
  enabled: z.boolean().optional(),
  entryPoint: z.string().optional(),
  issuer: z.string().optional(),
  cert: z.string().optional(),
  clientId: z.string().optional(),
  clientSecret: z.string().optional(),
  authorizationURL: z.string().optional(),
  tokenURL: z.string().optional(),
  jitEnabled: z.boolean().optional(),
  defaultRole: z.enum(['ROOT', 'ADMIN', 'MANAGER', 'MEMBER']).optional(),
  roleMapping: z.record(z.string(), z.string()).optional(),
});

export const createSSORouter = (ssoService: SSOService) => {
  return createTRPCRouter({
    getProviders: protectedProcedure.query(async ({ ctx }) => {
      return ssoService.getEnabledProviders(ctx.tenant.id);
    }),

    createProvider: protectedProcedure
      .input(CreateSSOProviderSchema)
      .mutation(async ({ ctx, input }) => {
        return ssoService.createProvider({
          ...input,
          tenantId: ctx.tenant.id,
        });
      }),

    updateProvider: protectedProcedure
      .input(UpdateSSOProviderSchema)
      .mutation(async ({ input }) => {
        const { providerId, ...data } = input;
        return ssoService.updateProvider(providerId, data);
      }),

    deleteProvider: protectedProcedure
      .input(z.object({ providerId: z.string() }))
      .mutation(async ({ input }) => {
        return ssoService.deleteProvider(input.providerId);
      }),

    listSessions: protectedProcedure.query(async ({ ctx }) => {
      return ssoService.listSessions(ctx.tenant.id);
    }),

    revokeSession: protectedProcedure
      .input(z.object({ sessionId: z.string() }))
      .mutation(async ({ input }) => {
        return ssoService.revokeSession(input.sessionId);
      }),
  });
};
