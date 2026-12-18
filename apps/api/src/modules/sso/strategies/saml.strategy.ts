import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import {
  Strategy,
  Profile,
  VerifiedCallback,
  PassportSamlConfig,
} from '@node-saml/passport-saml';
import { SSOService } from '../sso.service';
import { PrismaService } from '../../../prisma/prisma.service';
import { ConfigService } from '@nestjs/config';
import { getSamlCallbackUrl } from '../../../config/url.utils';

// Nest appends its verifier callback at runtime; the current node-saml package
// also exposes that callback as a required constructor argument in its types.
const NestCompatibleSamlStrategy = Strategy as unknown as new (
  options: PassportSamlConfig,
) => Strategy;

@Injectable()
export class SamlStrategy extends PassportStrategy(NestCompatibleSamlStrategy, 'saml') {
  constructor(
    private readonly ssoService: SSOService,
    private readonly prisma: PrismaService,
    configService: ConfigService,
  ) {
    // Dummy cert for initialization - will be replaced dynamically per request
    const dummyCert = `-----BEGIN CERTIFICATE-----
MIICajCCAdOgAwIBAgIBADANBgkqhkiG9w0BAQ0FADBSMQswCQYDVQQGEwJ1czEL
MAkGA1UECAwCQ0ExFjAUBgNVBAcMDVNhbiBGcmFuY2lzY28xDTALBgNVBAoMBE9r
dGExDzANBgNVBAMMBkR1bW15MB4XDTE5MDYyNDE4MjAwMFoXDTI5MDYyNDE4MjAw
MFowUjELMAkGA1UEBhMCdXMxCzAJBgNVBAgMAkNBMRYwFAYDVQQHDA1TYW4gRnJh
bmNpc2NvMQ0wCwYDVQQKDARPa3RhMQ8wDQYDVQQDDAZEdW1teTCBnzANBgkqhkiG
9w0BAQEFAAOBjQAwgYkCgYEAl7i9lCJVXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXX
XXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXX
XXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXX
XXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXX
XwIDAQABo1AwTjAdBgNVHQ4EFgQUDummy0000000000000000000000000000wHw
YDVR0jBBgwFoAUDummy0000000000000000000000000000wDAYDVR0TAQH/BAIw
ADANBgkqhkiG9w0BAQ0FAAOBgQBDummy000000000000000000000000000000000
XXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXX
XXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXX
XXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXX
==
-----END CERTIFICATE-----`;

    super({
      passReqToCallback: true,
      callbackUrl: getSamlCallbackUrl(configService),
      entryPoint: 'http://dummy.example.com/saml',
      issuer: 'dummy-issuer',
      idpCert: dummyCert,
      acceptedClockSkewMs: 5000,
      identifierFormat: 'urn:oasis:names:tc:SAML:1.1:nameid-format:emailAddress',
    });
  }

  async validate(
    req: any,
    profile: Profile,
    done: VerifiedCallback,
  ): Promise<any> {
    try {
      const providerId = req.query.providerId || req.body.RelayState;

      if (!providerId) {
        return done(new UnauthorizedException('Provider ID not found'), undefined);
      }

      const provider = await this.prisma.sSOProvider.findUnique({
        where: { id: providerId },
      });

      if (!provider || !provider.enabled) {
        return done(new UnauthorizedException('SSO provider not found or disabled'), undefined);
      }

      // Update strategy config dynamically
      if (this._saml?.options) {
        this._saml.options.entryPoint = provider.entryPoint || '';
        this._saml.options.issuer = provider.issuer || '';
        this._saml.options.idpCert = provider.cert || '';
      }

      const email = profile.email || profile.nameID;
      if (!email) {
        return done(new UnauthorizedException('Email not provided by IdP'), undefined);
      }

      const samlProfile = {
        email,
        nameID: profile.nameID,
        displayName: (profile.displayName || profile.name || '') as string,
        firstName: (profile.firstName || profile.givenName || '') as string,
        lastName: (profile.lastName || profile.surname || '') as string,
        groups: (profile as any).groups || [],
        sessionIndex: profile.sessionIndex,
        attributes: profile,
      };

      const { user, session } = await this.ssoService.handleSAMLLogin(
        samlProfile,
        providerId,
      );

      return done(null, { user, session });
    } catch (error) {
      return done(error instanceof Error ? error : new Error('Unknown error'), undefined);
    }
  }
}
