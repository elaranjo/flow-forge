import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { Strategy, VerifyCallback } from 'passport-oauth2';
import { SSOService } from '../sso.service';
import { PrismaService } from '../../../prisma/prisma.service';
import { ConfigService } from '@nestjs/config';
import { getOauth2CallbackUrl } from '../../../config/url.utils';

@Injectable()
export class OAuth2Strategy extends PassportStrategy(Strategy, 'oauth2') {
  constructor(
    private readonly ssoService: SSOService,
    private readonly prisma: PrismaService,
    configService: ConfigService,
  ) {
    // Dummy config for initialization - will be replaced dynamically per request
    super({
      authorizationURL: 'http://dummy.example.com/oauth/authorize',
      tokenURL: 'http://dummy.example.com/oauth/token',
      clientID: 'dummy-client-id',
      clientSecret: 'dummy-client-secret',
      callbackURL: getOauth2CallbackUrl(configService),
      passReqToCallback: true,
    });
  }

  async validate(
    req: any,
    accessToken: string,
    refreshToken: string,
    profile: any,
    done: VerifyCallback,
  ): Promise<any> {
    try {
      const providerId = req.query.state;

      if (!providerId) {
        return done(new UnauthorizedException('Provider ID not found'), undefined);
      }

      const provider = await this.prisma.sSOProvider.findUnique({
        where: { id: providerId },
      });

      if (!provider || !provider.enabled) {
        return done(new UnauthorizedException('SSO provider not found or disabled'), undefined);
      }

      // Note: OAuth2 configuration should be set in constructor
      // Dynamic config updates are not supported by passport-oauth2

      // Fetch user info from OAuth2 provider
      const userInfo = await this.fetchUserInfo(accessToken, provider);

      const email = userInfo.email;
      if (!email) {
        return done(new UnauthorizedException('Email not provided by IdP'), undefined);
      }

      const samlProfile = {
        email,
        nameID: email,
        displayName: userInfo.name || email.split('@')[0],
        firstName: userInfo.given_name,
        lastName: userInfo.family_name,
        groups: userInfo.groups || [],
        sessionIndex: `oauth2-${Date.now()}`,
        attributes: userInfo,
      };

      const { user, session } = await this.ssoService.handleSAMLLogin(
        samlProfile,
        providerId,
      );

      return done(null, { user, session, accessToken, refreshToken });
    } catch (error) {
      return done(error, null);
    }
  }

  private async fetchUserInfo(accessToken: string, provider: any): Promise<any> {
    // This would be implemented based on the provider
    // For now, return a mock response
    return {
      email: 'user@example.com',
      name: 'User Name',
      given_name: 'User',
      family_name: 'Name',
      groups: [],
    };
  }
}
