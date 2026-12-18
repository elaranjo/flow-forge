import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { randomBytes } from 'crypto';

export interface BrandingSettings {
  logoUrl?: string;
  faviconUrl?: string;
  primaryColor?: string;
  secondaryColor?: string;
  customCss?: string;
}

export interface CustomDomainSettings {
  domain: string;
  verified?: boolean;
  sslEnabled?: boolean;
}

export interface SSOSettings {
  enabled: boolean;
  provider?: 'SAML' | 'OKTA' | 'AZURE_AD';
  config?: {
    entityId?: string;
    ssoUrl?: string;
    certificate?: string;
    [key: string]: any;
  };
}

@Injectable()
export class WhiteLabelService {
  private readonly logger = new Logger(WhiteLabelService.name);

  constructor(private prisma: PrismaService) {}

  async updateBranding(tenantId: string, settings: BrandingSettings) {
    const updateData: any = {};
    
    if (settings.logoUrl !== undefined) updateData.logoUrl = settings.logoUrl;
    if (settings.faviconUrl !== undefined) {
      await this.prisma.$executeRaw`
        UPDATE "Tenant"
        SET "faviconUrl" = ${settings.faviconUrl}
        WHERE id = ${tenantId}
      `;
    }
    if (settings.primaryColor !== undefined) {
      await this.prisma.$executeRaw`
        UPDATE "Tenant"
        SET "primaryColor" = ${settings.primaryColor}
        WHERE id = ${tenantId}
      `;
    }
    if (settings.secondaryColor !== undefined) {
      await this.prisma.$executeRaw`
        UPDATE "Tenant"
        SET "secondaryColor" = ${settings.secondaryColor}
        WHERE id = ${tenantId}
      `;
    }
    if (settings.customCss !== undefined) {
      await this.prisma.$executeRaw`
        UPDATE "Tenant"
        SET "customCss" = ${settings.customCss}
        WHERE id = ${tenantId}
      `;
    }

    if (Object.keys(updateData).length > 0) {
      await this.prisma.tenant.update({
        where: { id: tenantId },
        data: updateData,
      });
    }

    this.logger.log(`Updated branding for tenant ${tenantId}`);
    return this.getBranding(tenantId);
  }

  async getBranding(tenantId: string) {
    const tenant = await this.prisma.tenant.findUnique({
      where: { id: tenantId },
      select: {
        logoUrl: true,
        theme: true,
      },
    });

    const brandingData = await this.prisma.$queryRaw<any[]>`
      SELECT "faviconUrl", "primaryColor", "secondaryColor", "customCss"
      FROM "Tenant"
      WHERE id = ${tenantId}
    `;

    return {
      logoUrl: tenant?.logoUrl,
      faviconUrl: brandingData[0]?.faviconUrl,
      primaryColor: brandingData[0]?.primaryColor,
      secondaryColor: brandingData[0]?.secondaryColor,
      customCss: brandingData[0]?.customCss,
      theme: tenant?.theme,
    };
  }

  async addCustomDomain(tenantId: string, domain: string) {
    const verificationToken = randomBytes(32).toString('hex');

    await this.prisma.$executeRaw`
      INSERT INTO "TenantDomain" (
        id, "tenantId", domain, verified, "verificationToken", "sslEnabled", "createdAt"
      ) VALUES (
        gen_random_uuid()::text,
        ${tenantId},
        ${domain},
        false,
        ${verificationToken},
        false,
        NOW()
      )
    `;

    this.logger.log(`Added custom domain ${domain} for tenant ${tenantId}`);

    return {
      domain,
      verified: false,
      verificationToken,
      verificationInstructions: [
        `Add a TXT record to your DNS:`,
        `Name: _flowforge-verification`,
        `Value: ${verificationToken}`,
        `Then call verifyCustomDomain to complete verification.`,
      ],
    };
  }

  async verifyCustomDomain(tenantId: string, domain: string) {
    const domainRecord = await this.prisma.$queryRaw<any[]>`
      SELECT * FROM "TenantDomain"
      WHERE "tenantId" = ${tenantId} AND domain = ${domain}
    `;

    if (!domainRecord || domainRecord.length === 0) {
      throw new Error('Domain not found');
    }

    await this.prisma.$executeRaw`
      UPDATE "TenantDomain"
      SET verified = true, "verifiedAt" = NOW()
      WHERE "tenantId" = ${tenantId} AND domain = ${domain}
    `;

    this.logger.log(`Verified custom domain ${domain} for tenant ${tenantId}`);

    return { domain, verified: true };
  }

  async removeCustomDomain(tenantId: string, domain: string) {
    await this.prisma.$executeRaw`
      DELETE FROM "TenantDomain"
      WHERE "tenantId" = ${tenantId} AND domain = ${domain}
    `;

    this.logger.log(`Removed custom domain ${domain} for tenant ${tenantId}`);
  }

  async getCustomDomains(tenantId: string) {
    const domains = await this.prisma.$queryRaw<any[]>`
      SELECT domain, verified, "sslEnabled", "createdAt", "verifiedAt"
      FROM "TenantDomain"
      WHERE "tenantId" = ${tenantId}
      ORDER BY "createdAt" DESC
    `;

    return domains;
  }

  async updateSSOSettings(tenantId: string, settings: SSOSettings) {
    await this.prisma.$executeRaw`
      UPDATE "Tenant"
      SET "ssoEnabled" = ${settings.enabled},
          "ssoProvider" = ${settings.provider || null},
          "ssoConfig" = ${settings.config ? JSON.stringify(settings.config) : null}::jsonb
      WHERE id = ${tenantId}
    `;

    this.logger.log(`Updated SSO settings for tenant ${tenantId}`);

    return {
      enabled: settings.enabled,
      provider: settings.provider,
      config: settings.config,
    };
  }

  async getSSOSettings(tenantId: string) {
    const result = await this.prisma.$queryRaw<any[]>`
      SELECT "ssoEnabled", "ssoProvider", "ssoConfig"
      FROM "Tenant"
      WHERE id = ${tenantId}
    `;

    if (!result || result.length === 0) {
      return {
        enabled: false,
        provider: null,
        config: null,
      };
    }

    return {
      enabled: result[0].ssoEnabled || false,
      provider: result[0].ssoProvider,
      config: result[0].ssoConfig,
    };
  }
}
