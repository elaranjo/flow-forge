import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { ConfigService } from '@nestjs/config';
import { getPublicApiUrl, getSamlCallbackUrl } from '../../config/url.utils';

@Injectable()
export class SSOMetadataService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
  ) {}

  async generateSAMLMetadata(providerId: string): Promise<string> {
    const provider = await this.prisma.sSOProvider.findUnique({
      where: { id: providerId },
    });

    if (!provider) {
      throw new Error('Provider not found');
    }

    const callbackUrl = getSamlCallbackUrl(this.configService);
    const entityId = provider.issuer || `flowforge-${provider.tenantId}`;

    return `<?xml version="1.0" encoding="UTF-8"?>
<md:EntityDescriptor xmlns:md="urn:oasis:names:tc:SAML:2.0:metadata"
                     entityID="${entityId}">
  <md:SPSSODescriptor
      AuthnRequestsSigned="false"
      WantAssertionsSigned="true"
      protocolSupportEnumeration="urn:oasis:names:tc:SAML:2.0:protocol">
    
    <md:KeyDescriptor use="signing">
      <ds:KeyInfo xmlns:ds="http://www.w3.org/2000/09/xmldsig#">
        <ds:X509Data>
          <ds:X509Certificate>${provider.cert || 'CERTIFICATE_PLACEHOLDER'}</ds:X509Certificate>
        </ds:X509Data>
      </ds:KeyInfo>
    </md:KeyDescriptor>
    
    <md:NameIDFormat>urn:oasis:names:tc:SAML:1.1:nameid-format:emailAddress</md:NameIDFormat>
    
    <md:AssertionConsumerService
        Binding="urn:oasis:names:tc:SAML:2.0:bindings:HTTP-POST"
        Location="${callbackUrl}"
        index="1"/>
  </md:SPSSODescriptor>
  
  <md:Organization>
    <md:OrganizationName xml:lang="en">FlowForge</md:OrganizationName>
    <md:OrganizationDisplayName xml:lang="en">FlowForge Workflows</md:OrganizationDisplayName>
    <md:OrganizationURL xml:lang="en">https://flowforge.io</md:OrganizationURL>
  </md:Organization>
  
  <md:ContactPerson contactType="technical">
    <md:EmailAddress>support@flowforge.io</md:EmailAddress>
  </md:ContactPerson>
</md:EntityDescriptor>`;
  }

  async generateOIDCDiscovery(tenantId: string): Promise<any> {
    const baseUrl = getPublicApiUrl(this.configService);

    return {
      issuer: `${baseUrl}/auth/sso/oidc/${tenantId}`,
      authorization_endpoint: `${baseUrl}/auth/sso/oauth2/authorize`,
      token_endpoint: `${baseUrl}/auth/sso/oauth2/token`,
      userinfo_endpoint: `${baseUrl}/auth/sso/oauth2/userinfo`,
      jwks_uri: `${baseUrl}/auth/sso/oauth2/jwks`,
      response_types_supported: ['code', 'token', 'id_token'],
      subject_types_supported: ['public'],
      id_token_signing_alg_values_supported: ['RS256'],
      scopes_supported: ['openid', 'profile', 'email'],
      token_endpoint_auth_methods_supported: ['client_secret_basic', 'client_secret_post'],
      claims_supported: ['sub', 'email', 'name', 'given_name', 'family_name'],
    };
  }
}
