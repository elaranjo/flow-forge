import { z } from 'zod';

/**
 * Schema para criar URL de autenticação OAuth
 */
export const createAuthUrlSchema = z.object({
  provider: z.enum(['GOOGLE', 'MICROSOFT']),
  scopes: z.array(z.string()).optional(),
});

/**
 * Schema para processar callback OAuth
 */
export const handleCallbackSchema = z.object({
  provider: z.enum(['GOOGLE', 'MICROSOFT']),
  code: z.string(),
});

/**
 * Schema para revogar conexão
 */
export const revokeConnectionSchema = z.object({
  connectionId: z.string(),
});

/**
 * Schema de resposta para OAuthConnection (sem tokens sensíveis)
 */
export const oauthConnectionPublicSchema = z.object({
  id: z.string(),
  tenantId: z.string(),
  provider: z.enum(['GOOGLE', 'MICROSOFT']),
  label: z.string().nullable(),
  email: z.string().nullable(),
  scopes: z.array(z.string()),
  createdAt: z.date(),
  updatedAt: z.date(),
  expiresAt: z.date().nullable(),
});

export type CreateAuthUrlInput = z.infer<typeof createAuthUrlSchema>;
export type HandleCallbackInput = z.infer<typeof handleCallbackSchema>;
export type RevokeConnectionInput = z.infer<typeof revokeConnectionSchema>;
export type OAuthConnectionPublic = z.infer<typeof oauthConnectionPublicSchema>;
