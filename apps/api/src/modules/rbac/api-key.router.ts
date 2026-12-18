import { z } from 'zod';
import { crmProtectedProcedure, createTRPCRouter } from '../../trpc/trpc';
import { ApiKeyService } from './api-key.service';
import { Injectable } from '@nestjs/common';

const ApiKeyScopeSchema = z.enum(['READ', 'WRITE', 'EXECUTE', 'ADMIN']);

const createApiKeySchema = z.object({
  name: z.string().min(1).max(100),
  description: z.string().optional(),
  scopes: z.array(ApiKeyScopeSchema).min(1),
  allowedResources: z.record(z.string(), z.array(z.string())).optional(),
  ipWhitelist: z.array(z.string()).optional(),
  rateLimit: z.number().int().positive().optional(),
  expiresAt: z.date().optional(),
});

const updateApiKeySchema = z.object({
  apiKeyId: z.string(),
  name: z.string().min(1).max(100).optional(),
  description: z.string().optional(),
  scopes: z.array(ApiKeyScopeSchema).optional(),
  allowedResources: z.record(z.string(), z.array(z.string())).optional(),
  ipWhitelist: z.array(z.string()).optional(),
  rateLimit: z.number().int().positive().optional(),
  expiresAt: z.date().optional(),
  isActive: z.boolean().optional(),
});

const apiKeyIdSchema = z.object({
  apiKeyId: z.string(),
});

const validateApiKeySchema = z.object({
  apiKey: z.string(),
  ipAddress: z.string().optional(),
});

const listApiKeysSchema = z.object({
  isActive: z.boolean().optional(),
  scope: ApiKeyScopeSchema.optional(),
  search: z.string().optional(),
}).optional();

@Injectable()
export class ApiKeyRouter {
  constructor(private apiKeyService: ApiKeyService) { }

  apiKeyRouter = createApiKeyRouter(this.apiKeyService);
}

export function createApiKeyRouter(apiKeyService: ApiKeyService) {
  return createTRPCRouter({
    // Criar API key
    createApiKey: crmProtectedProcedure
      .input(createApiKeySchema)
      .mutation(async ({ input, ctx }) => {
        return apiKeyService.createApiKey({
          name: input.name,
          description: input.description,
          tenantId: ctx.tenant.id,
          userId: ctx.user.id,
          scopes: input.scopes as any[],
          allowedResources: input.allowedResources,
          ipWhitelist: input.ipWhitelist,
          rateLimit: input.rateLimit,
          expiresAt: input.expiresAt,
        });
      }),

    // Listar API keys do tenant com filtros
    listApiKeys: crmProtectedProcedure
      .input(listApiKeysSchema)
      .query(async ({ input, ctx }) => {
        return apiKeyService.listApiKeys(ctx.tenant.id, input);
      }),

    // Listar minhas API keys com filtros
    listMyApiKeys: crmProtectedProcedure
      .input(listApiKeysSchema)
      .query(async ({ input, ctx }) => {
        return apiKeyService.listApiKeys(ctx.tenant.id, {
          ...input,
          userId: ctx.user.id,
        });
      }),

    // Obter detalhes de uma API key
    getApiKey: crmProtectedProcedure
      .input(apiKeyIdSchema)
      .query(async ({ input, ctx }) => {
        return apiKeyService.getApiKey(input.apiKeyId, ctx.tenant.id);
      }),

    // Atualizar API key
    updateApiKey: crmProtectedProcedure
      .input(updateApiKeySchema)
      .mutation(async ({ input, ctx }) => {
        const { apiKeyId, ...data } = input;
        return apiKeyService.updateApiKey(
          apiKeyId,
          ctx.tenant.id,
          ctx.user.id,
          {
            ...data,
            scopes: data.scopes as any[] | undefined,
          },
        );
      }),

    // Revogar API key
    revokeApiKey: crmProtectedProcedure
      .input(apiKeyIdSchema)
      .mutation(async ({ input, ctx }) => {
        await apiKeyService.revokeApiKey(
          input.apiKeyId,
          ctx.tenant.id,
          ctx.user.id,
        );
        return { success: true };
      }),

    // Deletar API key
    deleteApiKey: crmProtectedProcedure
      .input(apiKeyIdSchema)
      .mutation(async ({ input, ctx }) => {
        await apiKeyService.deleteApiKey(
          input.apiKeyId,
          ctx.tenant.id,
          ctx.user.id,
        );
        return { success: true };
      }),

    // Validar API key (para uso interno)
    validateApiKey: crmProtectedProcedure
      .input(validateApiKeySchema)
      .query(async ({ input }) => {
        return apiKeyService.validateApiKey(input.apiKey, input.ipAddress);
      }),
  });
}
