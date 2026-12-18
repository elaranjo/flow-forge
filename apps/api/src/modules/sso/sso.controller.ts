import { Controller, Get, Post, Body, Param, Query, Req, Res, UseGuards, Header } from '@nestjs/common';
import { Request, Response } from 'express';
import { SSOService } from './sso.service';
import { SSOJwtService } from './sso-jwt.service';
import { SSOMetadataService } from './sso-metadata.service';
import { SamlAuthGuard } from './guards/saml-auth.guard';
import { OAuth2AuthGuard } from './guards/oauth2-auth.guard';

type SSOProviderType = 'SAML' | 'OAUTH2' | 'OIDC' | 'GOOGLE' | 'AZURE_AD' | 'OKTA';

@Controller('auth/sso')
export class SSOController {
  constructor(
    private readonly ssoService: SSOService,
    private readonly jwtService: SSOJwtService,
    private readonly metadataService: SSOMetadataService,
  ) {}

  @Get('providers/:tenantId')
  async getProviders(@Param('tenantId') tenantId: string) {
    return this.ssoService.getEnabledProviders(tenantId);
  }

  @Get('saml/login')
  @UseGuards(SamlAuthGuard)
  async samlLogin(
    @Query('tenant') tenantId: string,
    @Query('providerId') providerId: string,
    @Req() req: Request,
  ) {
    // This will trigger the SAML authentication flow
    // The guard will redirect to the IdP
  }

  @Post('saml/callback')
  @UseGuards(SamlAuthGuard)
  async samlCallback(@Req() req: any, @Res() res: Response) {
    try {
      const { user, session } = req.user;

      // Generate JWT token
      const token = this.jwtService.generateToken({
        userId: user.id,
        email: user.email,
        tenantId: user.tenantId,
        sessionId: session.sessionId,
        provider: 'SAML',
      });

      const refreshToken = this.jwtService.generateRefreshToken();

      // Set secure HTTP-only cookie
      res.cookie('sso_token', token, {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'lax',
        maxAge: 8 * 60 * 60 * 1000, // 8 hours
      });

      res.cookie('sso_refresh', refreshToken, {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'lax',
        maxAge: 30 * 24 * 60 * 60 * 1000, // 30 days
      });

      return res.redirect(`/dashboard?sso=success`);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown error';
      return res.redirect(`/login?error=sso_failed&message=${encodeURIComponent(message)}`);
    }
  }

  @Get('sessions/:tenantId')
  async listSessions(@Param('tenantId') tenantId: string) {
    return this.ssoService.listSessions(tenantId);
  }

  @Post('sessions/:sessionId/revoke')
  async revokeSession(@Param('sessionId') sessionId: string) {
    await this.ssoService.revokeSession(sessionId);
    return { success: true };
  }

  @Get('metadata/saml/:providerId')
  @Header('Content-Type', 'application/xml')
  async getSAMLMetadata(@Param('providerId') providerId: string) {
    return this.metadataService.generateSAMLMetadata(providerId);
  }

  @Get('metadata/oidc/:tenantId/.well-known/openid-configuration')
  async getOIDCDiscovery(@Param('tenantId') tenantId: string) {
    return this.metadataService.generateOIDCDiscovery(tenantId);
  }
}
