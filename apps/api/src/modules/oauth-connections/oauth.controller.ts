import { Controller, Get, Param, Query, Res, Logger } from '@nestjs/common';
import { Response } from 'express';
import { OAuthConnectionsService } from './oauth-connections.service';
import { ConfigService } from '@nestjs/config';
import { getAppUrl } from '../../config/url.utils';

/**
 * Controller para receber callbacks OAuth dos provedores
 *
 * Este controller é necessário porque o fluxo OAuth redireciona o usuário
 * de volta para a aplicação com um código de autorização na URL.
 */
@Controller('api/oauth/callback')
export class OAuthController {
  private readonly logger = new Logger(OAuthController.name);

  constructor(
    private readonly oauthService: OAuthConnectionsService,
    private readonly configService: ConfigService,
  ) {}

  /**
   * Rota de callback para Google e Microsoft OAuth
   *
   * O provedor OAuth redireciona para esta rota com:
   * - code: código de autorização
   * - state: tenantId (passado na URL de auth)
   * - error: se o usuário cancelou
   */
  @Get(':provider')
  async handleCallback(
    @Param('provider') provider: 'GOOGLE' | 'MICROSOFT',
    @Query('code') code: string,
    @Query('state') state: string,
    @Query('error') error: string,
    @Res() res: Response,
  ) {
    const appUrl = getAppUrl(this.configService);

    try {
      // Check for error from provider
      if (error) {
        this.logger.error(`OAuth error from ${provider}: ${error}`);
        return res.redirect(`${appUrl}/settings/integrations?error=oauth_denied`);
      }

      // Validate code
      if (!code) {
        this.logger.error('No code provided in OAuth callback');
        return res.redirect(`${appUrl}/settings/integrations?error=no_code`);
      }

      // Validate state (tenantId)
      const tenantId = state;
      if (!tenantId) {
        this.logger.error('No state (tenantId) provided in OAuth callback');
        return res.redirect(`${appUrl}/settings/integrations?error=no_state`);
      }

      // Process the callback and store tokens
      await this.oauthService.handleOAuthCallback({
        tenantId,
        provider,
        code,
      });

      this.logger.log(`OAuth callback processed successfully for ${provider}`);

      // Redirect to settings page with success
      return res.redirect(`${appUrl}/settings/integrations?success=oauth_connected`);
    } catch (error) {
      this.logger.error(`OAuth callback failed: ${error}`);
      return res.redirect(`${appUrl}/settings/integrations?error=oauth_failed`);
    }
  }
}
