import { createTRPCRouter, protectedProcedure, tenantGuard } from '../../trpc/trpc';
import { z } from 'zod';
import type { OAuthConnectionsService } from './oauth-connections.service';
import {
  createAuthUrlSchema,
  handleCallbackSchema,
  revokeConnectionSchema,
} from './oauth-connections.dto';

export const createOAuthConnectionsRouter = (
  oauthConnectionsService: OAuthConnectionsService,
) =>
  createTRPCRouter({
    /**
     * Lista todas as conexões OAuth do tenant
     */
    list: protectedProcedure.query(async ({ ctx }) => {
      if (!ctx.tenant?.id) {
        throw new Error('Tenant required');
      }

      return oauthConnectionsService.listConnections(ctx.tenant.id);
    }),

    /**
     * Gera URL de autorização OAuth
     */
    createAuthUrl: protectedProcedure
      .input(createAuthUrlSchema)
      .mutation(async ({ input, ctx }) => {
        if (!ctx.tenant?.id) {
          throw new Error('Tenant required');
        }

        return oauthConnectionsService.createAuthUrl({
          tenantId: ctx.tenant.id,
          provider: input.provider,
          scopes: input.scopes,
        });
      }),

    /**
     * Processa callback OAuth e armazena tokens
     */
    handleCallback: protectedProcedure
      .input(handleCallbackSchema)
      .mutation(async ({ input, ctx }) => {
        if (!ctx.tenant?.id) {
          throw new Error('Tenant required');
        }

        return oauthConnectionsService.handleOAuthCallback({
          tenantId: ctx.tenant.id,
          provider: input.provider,
          code: input.code,
        });
      }),

    /**
     * Revoga conexão OAuth
     */
    revoke: protectedProcedure
      .input(revokeConnectionSchema)
      .mutation(async ({ input, ctx }) => {
        if (!ctx.tenant?.id) {
          throw new Error('Tenant required');
        }

        await oauthConnectionsService.revokeConnection({
          tenantId: ctx.tenant.id,
          connectionId: input.connectionId,
        });
      }),
  });
