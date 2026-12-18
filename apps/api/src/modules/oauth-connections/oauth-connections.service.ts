import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { ConfigService } from '@nestjs/config';
import { TRPCError } from '@trpc/server';
import type { OAuthProvider } from '@prisma/client';
import { getAppUrl } from '../../config/url.utils';

/**
 * Scopes padrão para Google OAuth
 */
const GOOGLE_DEFAULT_SCOPES = [
  'https://www.googleapis.com/auth/calendar',           // Calendar
  'https://www.googleapis.com/auth/gmail.send',         // Email (envio)
  'https://www.googleapis.com/auth/drive.readonly',     // Drive (leitura)
  'https://www.googleapis.com/auth/contacts.readonly',  // Contatos
  'https://www.googleapis.com/auth/userinfo.email',     // Email do usuário
  'https://www.googleapis.com/auth/userinfo.profile',   // Perfil do usuário
];

/**
 * Scopes padrão para Microsoft OAuth
 */
const MICROSOFT_DEFAULT_SCOPES = [
  'Calendars.ReadWrite',
  'Mail.Send',
  'Files.Read',
  'Contacts.Read',
  'User.Read',
];

/**
 * Configuração OAuth por provider
 */
interface OAuthConfig {
  clientId: string | undefined;
  clientSecret: string | undefined;
  authUrl: string;
  tokenUrl: string;
  redirectUri: string;
  scopes: string[];
  userinfoUrl?: string;
}

@Injectable()
export class OAuthConnectionsService {
  private readonly logger = new Logger(OAuthConnectionsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
  ) {}

  /**
   * Lista todas as conexões OAuth do tenant (sem tokens sensíveis)
   */
  async listConnections(tenantId: string) {
    const connections = await this.prisma.oAuthConnection.findMany({
      where: { tenantId },
      select: {
        id: true,
        tenantId: true,
        provider: true,
        label: true,
        email: true,
        scopes: true,
        createdAt: true,
        updatedAt: true,
        expiresAt: true,
      },
      orderBy: { createdAt: 'desc' },
    });

    return connections;
  }

  /**
   * Gera URL de autorização OAuth
   */
  async createAuthUrl(params: {
    tenantId: string;
    provider: OAuthProvider;
    scopes?: string[];
  }) {
    const { tenantId, provider, scopes } = params;

    const config = this.getOAuthConfig(provider);

    if (!config.clientId) {
      throw new TRPCError({
        code: 'INTERNAL_SERVER_ERROR',
        message: `OAuth client not configured for ${provider}`,
      });
    }

    const scopesToUse = scopes?.length ? scopes : config.scopes;
    const state = tenantId;

    const params_url = new URLSearchParams({
      client_id: config.clientId,
      redirect_uri: config.redirectUri,
      response_type: 'code',
      scope: scopesToUse.join(provider === 'GOOGLE' ? ' ' : ' '),
      access_type: 'offline',
      prompt: 'consent',
      state,
    });

    // Microsoft usa scope separator diferente
    if (provider === 'MICROSOFT') {
      params_url.set('scope', scopesToUse.join(' '));
    }

    const authUrl = `${config.authUrl}?${params_url.toString()}`;

    this.logger.log(`Generated OAuth auth URL for ${provider}`);

    return { authUrl, provider };
  }

  /**
   * Processa callback OAuth e armazena os tokens
   */
  async handleOAuthCallback(params: {
    tenantId: string;
    provider: OAuthProvider;
    code: string;
  }) {
    const { tenantId, provider, code } = params;

    const config = this.getOAuthConfig(provider);

    if (!config.clientId || !config.clientSecret) {
      throw new TRPCError({
        code: 'INTERNAL_SERVER_ERROR',
        message: `OAuth client not configured for ${provider}`,
      });
    }

    try {
      // Exchange authorization code for tokens
      const tokenResponse = await fetch(config.tokenUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: new URLSearchParams({
          client_id: config.clientId,
          client_secret: config.clientSecret,
          code,
          redirect_uri: config.redirectUri,
          grant_type: 'authorization_code',
        }),
      });

      if (!tokenResponse.ok) {
        const errorText = await tokenResponse.text();
        this.logger.error(`Token exchange failed: ${errorText}`);
        throw new Error('Token exchange failed');
      }

      const tokenData = await tokenResponse.json();

      // Calculate expiration date
      const expiresAt = tokenData.expires_in
        ? new Date(Date.now() + tokenData.expires_in * 1000)
        : null;

      // Get user email from userinfo endpoint
      let email: string | null = null;
      if (config.userinfoUrl && tokenData.access_token) {
        try {
          const userinfoResponse = await fetch(config.userinfoUrl, {
            headers: {
              Authorization: `Bearer ${tokenData.access_token}`,
            },
          });

          if (userinfoResponse.ok) {
            const userinfo = await userinfoResponse.json();
            email = userinfo.email || userinfo.preferred_username || null;
          }
        } catch (error) {
          this.logger.warn(`Failed to fetch userinfo: ${error}`);
        }
      }

      // Check if connection already exists for this tenant+provider+email
      const existingConnection = await this.prisma.oAuthConnection.findFirst({
        where: {
          tenantId,
          provider,
          email,
        },
      });

      if (existingConnection) {
        // Update existing connection
        const updated = await this.prisma.oAuthConnection.update({
          where: {
            id: existingConnection.id,
          },
          data: {
            accessToken: tokenData.access_token,
            refreshToken: tokenData.refresh_token || existingConnection.refreshToken,
            expiresAt,
            scopes: provider === 'GOOGLE' ? GOOGLE_DEFAULT_SCOPES : MICROSOFT_DEFAULT_SCOPES,
          },
          select: {
            id: true,
            tenantId: true,
            provider: true,
            label: true,
            email: true,
            scopes: true,
            createdAt: true,
            updatedAt: true,
            expiresAt: true,
          },
        });

        this.logger.log(`Updated OAuth connection for ${provider} (${email})`);
        return updated;
      }

      // Create new connection
      const created = await this.prisma.oAuthConnection.create({
        data: {
          tenantId,
          provider,
          email,
          accessToken: tokenData.access_token,
          refreshToken: tokenData.refresh_token,
          expiresAt,
          scopes: provider === 'GOOGLE' ? GOOGLE_DEFAULT_SCOPES : MICROSOFT_DEFAULT_SCOPES,
        },
        select: {
          id: true,
          tenantId: true,
          provider: true,
          label: true,
          email: true,
          scopes: true,
          createdAt: true,
          updatedAt: true,
          expiresAt: true,
        },
      });

      this.logger.log(`Created OAuth connection for ${provider} (${email})`);
      return created;
    } catch (error) {
      this.logger.error(`OAuth callback failed: ${error}`);
      throw new TRPCError({
        code: 'INTERNAL_SERVER_ERROR',
        message: 'Failed to process OAuth callback',
      });
    }
  }

  /**
   * Revoga conexão OAuth e deleta do banco
   */
  async revokeConnection(params: {
    tenantId: string;
    connectionId: string;
  }) {
    const { tenantId, connectionId } = params;

    // Find the connection
    const connection = await this.prisma.oAuthConnection.findFirst({
      where: { id: connectionId, tenantId },
    });

    if (!connection) {
      throw new TRPCError({
        code: 'NOT_FOUND',
        message: 'OAuth connection not found',
      });
    }

    const config = this.getOAuthConfig(connection.provider as OAuthProvider);

    // Revoke the token with the provider
    try {
      if (connection.provider === 'GOOGLE') {
        await fetch(`https://oauth2.googleapis.com/revoke?token=${connection.accessToken}`, {
          method: 'POST',
        });
        this.logger.log(`Revoked Google OAuth token for ${connection.email}`);
      } else if (connection.provider === 'MICROSOFT') {
        // Microsoft doesn't have a standard revoke endpoint, just delete the connection
        this.logger.log(`Microsoft doesn't support token revocation, deleting connection`);
      }
    } catch (error) {
      this.logger.warn(`Failed to revoke token with provider: ${error}`);
      // Continue even if revocation fails
    }

    // Delete the connection from database
    await this.prisma.oAuthConnection.delete({
      where: { id: connectionId },
    });

    this.logger.log(`Deleted OAuth connection ${connectionId}`);
  }

  /**
   * Obtém access token válido para uma conexão (refresh se expirado)
   */
  async getAccessToken(connectionId: string): Promise<string> {
    const connection = await this.prisma.oAuthConnection.findUnique({
      where: { id: connectionId },
    });

    if (!connection) {
      throw new Error('OAuth connection not found');
    }

    // Check if token is expired or about to expire (5 min buffer)
    const now = new Date();
    const expiresAt = connection.expiresAt ? new Date(connection.expiresAt) : null;
    const isExpiringSoon = expiresAt && expiresAt.getTime() - now.getTime() < 5 * 60 * 1000;

    if (isExpiringSoon && connection.refreshToken) {
      // Refresh the token
      const config = this.getOAuthConfig(connection.provider as OAuthProvider);

      try {
        const tokenResponse = await fetch(config.tokenUrl, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/x-www-form-urlencoded',
          },
          body: new URLSearchParams({
            client_id: config.clientId!,
            client_secret: config.clientSecret!,
            refresh_token: connection.refreshToken,
            grant_type: 'refresh_token',
          }),
        });

        if (tokenResponse.ok) {
          const tokenData = await tokenResponse.json();

          // Update the connection with new tokens
          const updated = await this.prisma.oAuthConnection.update({
            where: { id: connectionId },
            data: {
              accessToken: tokenData.access_token,
              refreshToken: tokenData.refresh_token || connection.refreshToken,
              expiresAt: tokenData.expires_in
                ? new Date(Date.now() + tokenData.expires_in * 1000)
                : null,
            },
          });

          this.logger.log(`Refreshed OAuth token for ${connection.email}`);
          return updated.accessToken;
        }
      } catch (error) {
        this.logger.error(`Failed to refresh token: ${error}`);
      }
    }

    return connection.accessToken;
  }

  /**
   * Obtém configuração OAuth por provider
   */
  private getOAuthConfig(provider: OAuthProvider): OAuthConfig {
    const appUrl = getAppUrl(this.configService);

    if (provider === 'GOOGLE') {
      return {
        clientId: this.configService.get<string>('GOOGLE_CLIENT_ID'),
        clientSecret: this.configService.get<string>('GOOGLE_CLIENT_SECRET'),
        authUrl: 'https://accounts.google.com/o/oauth2/v2/auth',
        tokenUrl: 'https://oauth2.googleapis.com/token',
        userinfoUrl: 'https://www.googleapis.com/oauth2/v2/userinfo',
        redirectUri: `${appUrl}/api/oauth/callback/GOOGLE`,
        scopes: GOOGLE_DEFAULT_SCOPES,
      };
    }

    if (provider === 'MICROSOFT') {
      return {
        clientId: this.configService.get<string>('OUTLOOK_CLIENT_ID'),
        clientSecret: this.configService.get<string>('OUTLOOK_CLIENT_SECRET'),
        authUrl: 'https://login.microsoftonline.com/common/oauth2/v2.0/authorize',
        tokenUrl: 'https://login.microsoftonline.com/common/oauth2/v2.0/token',
        userinfoUrl: 'https://graph.microsoft.com/v1.0/me',
        redirectUri: `${appUrl}/api/oauth/callback/MICROSOFT`,
        scopes: MICROSOFT_DEFAULT_SCOPES,
      };
    }

    throw new Error(`Unknown OAuth provider: ${provider}`);
  }
}
