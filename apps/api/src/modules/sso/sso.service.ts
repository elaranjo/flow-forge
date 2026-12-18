import { Injectable, UnauthorizedException, Logger } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import {
  SSOProviderNotFoundException,
  SSOAuthenticationException,
  SSOJITProvisioningException,
} from './exceptions/sso.exceptions';

type SSOProviderType = 'SAML' | 'OAUTH2' | 'OIDC' | 'GOOGLE' | 'AZURE_AD' | 'OKTA';
type UserRole = 'ROOT' | 'ADMIN' | 'MANAGER' | 'MEMBER';

interface SAMLProfile {
  email?: string;
  nameID?: string;
  displayName?: string;
  firstName?: string;
  lastName?: string;
  groups?: string[];
  sessionIndex?: string;
  [key: string]: any;
}

interface JITProvisioningData {
  email: string;
  name: string;
  role: UserRole;
  tenantId: string;
}

@Injectable()
export class SSOService {
  private readonly logger = new Logger(SSOService.name);

  constructor(private readonly prisma: PrismaService) {}

  async getProviderByTenant(tenantId: string, providerType: SSOProviderType) {
    return this.prisma.sSOProvider.findFirst({
      where: {
        tenantId,
        provider: providerType,
        enabled: true,
      },
    });
  }

  async getEnabledProviders(tenantId: string) {
    return this.prisma.sSOProvider.findMany({
      where: {
        tenantId,
        enabled: true,
      },
      select: {
        id: true,
        provider: true,
        name: true,
      },
    });
  }

  async handleSAMLLogin(profile: SAMLProfile, providerId: string) {
    this.logger.log(`SSO login attempt for provider ${providerId}`);

    const provider = await this.prisma.sSOProvider.findUnique({
      where: { id: providerId },
    });

    if (!provider) {
      this.logger.error(`SSO provider not found: ${providerId}`);
      throw new SSOProviderNotFoundException(providerId);
    }

    if (!provider.enabled) {
      this.logger.warn(`SSO provider disabled: ${providerId}`);
      throw new SSOProviderNotFoundException(provider.name);
    }

    const email = profile.email || profile.nameID;
    if (!email) {
      this.logger.error('Email not provided by SSO provider');
      throw new SSOAuthenticationException('Email not provided by identity provider');
    }

    // Find or create user (JIT provisioning)
    let user = await this.prisma.user.findUnique({
      where: { email },
    });

    if (!user && provider.jitEnabled) {
      // JIT Provisioning
      this.logger.log(`JIT provisioning user: ${email}`);
      
      try {
        const role = this.mapRoleFromGroups(
          profile.groups || [],
          provider.roleMapping as Record<string, string> | null,
        );

        user = await this.createUserViaJIT({
          email,
          name: profile.displayName || profile.firstName || email.split('@')[0],
          role: role as UserRole,
          tenantId: provider.tenantId,
        });

        this.logger.log(`User created via JIT: ${user.id}`);
      } catch (error) {
        const errorMessage = error instanceof Error ? error.message : 'Unknown error';
        this.logger.error(`JIT provisioning failed: ${errorMessage}`);
        throw new SSOJITProvisioningException(errorMessage);
      }
    }

    if (!user) {
      this.logger.warn(`User not found and JIT disabled: ${email}`);
      throw new SSOAuthenticationException(
        'User not found and JIT provisioning is disabled for this provider',
      );
    }

    // Create SSO session
    const session = await this.prisma.sSOSession.create({
      data: {
        userId: user.id,
        providerId: provider.id,
        sessionId: profile.sessionIndex || `session-${Date.now()}`,
        nameId: profile.nameID,
        attributes: profile,
        expiresAt: new Date(Date.now() + 8 * 60 * 60 * 1000), // 8 hours
      },
    });

    return { user, session };
  }

  private mapRoleFromGroups(
    groups: string[],
    roleMapping: Record<string, string> | null,
  ): string {
    if (!groups || !roleMapping) {
      return 'MEMBER';
    }

    for (const group of groups) {
      if (roleMapping[group]) {
        return roleMapping[group];
      }
    }

    return 'MEMBER';
  }

  private async createUserViaJIT(data: JITProvisioningData) {
    return this.prisma.user.create({
      data: {
        email: data.email,
        name: data.name,
        role: data.role,
        tenantId: data.tenantId,
      },
    });
  }

  async validateSSOSession(sessionId: string) {
    const session = await this.prisma.sSOSession.findUnique({
      where: { sessionId },
      include: { user: true, provider: true },
    });

    if (!session || session.expiresAt < new Date()) {
      return null;
    }

    return session.user;
  }

  async createProvider(data: {
    tenantId: string;
    provider: SSOProviderType;
    name: string;
    enabled?: boolean;
    entryPoint?: string;
    issuer?: string;
    cert?: string;
    clientId?: string;
    clientSecret?: string;
    authorizationURL?: string;
    tokenURL?: string;
    jitEnabled?: boolean;
    defaultRole?: UserRole;
    roleMapping?: Record<string, string>;
  }) {
    return this.prisma.sSOProvider.create({
      data: {
        ...data,
        enabled: data.enabled ?? true,
        jitEnabled: data.jitEnabled ?? false,
        defaultRole: data.defaultRole ?? 'MEMBER',
        roleMapping: data.roleMapping || undefined,
      },
    });
  }

  async updateProvider(
    providerId: string,
    data: {
      name?: string;
      enabled?: boolean;
      entryPoint?: string;
      issuer?: string;
      cert?: string;
      clientId?: string;
      clientSecret?: string;
      authorizationURL?: string;
      tokenURL?: string;
      jitEnabled?: boolean;
      defaultRole?: UserRole;
      roleMapping?: Record<string, string>;
    },
  ) {
    return this.prisma.sSOProvider.update({
      where: { id: providerId },
      data,
    });
  }

  async deleteProvider(providerId: string) {
    // Delete all sessions first
    await this.prisma.sSOSession.deleteMany({
      where: { providerId },
    });

    return this.prisma.sSOProvider.delete({
      where: { id: providerId },
    });
  }

  async listSessions(tenantId: string) {
    return this.prisma.sSOSession.findMany({
      where: {
        provider: {
          tenantId,
        },
      },
      include: {
        user: {
          select: {
            id: true,
            email: true,
            name: true,
          },
        },
        provider: {
          select: {
            id: true,
            name: true,
            provider: true,
          },
        },
      },
      orderBy: {
        createdAt: 'desc',
      },
    });
  }

  async revokeSession(sessionId: string) {
    return this.prisma.sSOSession.delete({
      where: { sessionId },
    });
  }
}
