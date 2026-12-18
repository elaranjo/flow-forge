import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import type {
  UpsertModelMappingInput,
  UpsertCredentialInput,
} from './platform-admin.dto';
import type { ModelType, ModelSize, ProviderEnvironment, SalesIntegrationProvider } from '@prisma/client';

@Injectable()
export class PlatformAdminService {
  constructor(private readonly prisma: PrismaService) {}

  async listProviderReadiness() {
    return this.prisma.providerEnvironmentReadiness.findMany({
      orderBy: [{ environment: 'asc' }, { provider: 'asc' }],
      select: {
        provider: true,
        environment: true,
        accepted: true,
        acceptanceVersion: true,
        evidenceReference: true,
        authorizedScopes: true,
        configurationVerifiedAt: true,
        connectionVerifiedAt: true,
        acceptedByUserId: true,
        acceptedAt: true,
        blockedReason: true,
        updatedAt: true,
      },
    });
  }

  async setProviderReadiness(input: {
    actorUserId: string;
    provider: SalesIntegrationProvider;
    environment: ProviderEnvironment;
    accepted: boolean;
    acceptanceVersion?: string;
    evidenceReference?: string;
    authorizedScopes?: string[];
    configurationVerified?: boolean;
    connectionVerified?: boolean;
    blockedReason?: string;
  }) {
    if (input.accepted && (!input.acceptanceVersion || !input.evidenceReference || !input.authorizedScopes?.length || !input.configurationVerified || !input.connectionVerified)) {
      throw new Error('Acceptance requires a version, evidence reference, authorized scopes, and verified configuration and connection');
    }

    return this.prisma.$transaction(async (transaction) => {
      const where = { provider_environment: { provider: input.provider, environment: input.environment } };
      const existing = await transaction.providerEnvironmentReadiness.findUnique({ where });
      const state = {
        accepted: input.accepted,
        acceptanceVersion: input.accepted ? input.acceptanceVersion : null,
        evidenceReference: input.accepted ? input.evidenceReference : null,
        authorizedScopes: input.accepted ? input.authorizedScopes : [],
        configurationVerifiedAt: input.accepted && input.configurationVerified ? new Date() : null,
        connectionVerifiedAt: input.accepted && input.connectionVerified ? new Date() : null,
        acceptedByUserId: input.accepted ? input.actorUserId : null,
        acceptedAt: input.accepted ? new Date() : null,
        blockedReason: input.accepted ? null : (input.blockedReason ?? 'Provider acceptance is incomplete'),
      };
      const readiness = await transaction.providerEnvironmentReadiness.upsert({
        where,
        create: { provider: input.provider, environment: input.environment, ...state },
        update: state,
      });
      await transaction.providerReadinessAudit.create({
        data: {
          provider: input.provider,
          environment: input.environment,
          actorUserId: input.actorUserId,
          beforeState: existing ? {
            accepted: existing.accepted,
            acceptanceVersion: existing.acceptanceVersion,
            evidenceReference: existing.evidenceReference,
            authorizedScopes: existing.authorizedScopes,
            blockedReason: existing.blockedReason,
          } : undefined,
          afterState: {
            accepted: readiness.accepted,
            acceptanceVersion: readiness.acceptanceVersion,
            evidenceReference: readiness.evidenceReference,
            authorizedScopes: readiness.authorizedScopes,
            blockedReason: readiness.blockedReason,
          },
        },
      });
      return readiness;
    });
  }

  async listModelMappings() {
    return this.prisma.modelMapping.findMany({
      orderBy: [{ modelType: 'asc' }, { modelSize: 'asc' }],
    });
  }

  async upsertModelMapping(data: UpsertModelMappingInput) {
    const modelType = data.modelType as ModelType;
    const modelSize = data.modelSize as ModelSize;

    // If setting as default, unset other defaults for same type+size
    if (data.isDefault) {
      await this.prisma.modelMapping.updateMany({
        where: { modelType, modelSize, isDefault: true },
        data: { isDefault: false },
      });
    }

    return this.prisma.modelMapping.upsert({
      where: {
        modelType_modelSize_provider: {
          modelType,
          modelSize,
          provider: data.provider,
        },
      },
      create: {
        modelType,
        modelSize,
        provider: data.provider,
        model: data.model,
        label: data.label,
        isDefault: data.isDefault ?? false,
        enabled: data.enabled ?? true,
      },
      update: {
        model: data.model,
        label: data.label,
        ...(data.isDefault !== undefined && { isDefault: data.isDefault }),
        ...(data.enabled !== undefined && { enabled: data.enabled }),
      },
    });
  }

  async deleteModelMapping(id: string) {
    return this.prisma.modelMapping.delete({ where: { id } });
  }

  async listCredentials() {
    const credentials = await this.prisma.providerCredential.findMany({
      orderBy: { provider: 'asc' },
    });

    // Redact apiKey - show only last 4 characters
    return credentials.map((cred) => ({
      ...cred,
      apiKey: cred.apiKey.length > 4
        ? '••••' + cred.apiKey.slice(-4)
        : '••••',
    }));
  }

  async upsertCredential(data: UpsertCredentialInput) {
    // If setting as default, unset other defaults
    if (data.isDefault) {
      await this.prisma.providerCredential.updateMany({
        where: { isDefault: true },
        data: { isDefault: false },
      });
    }

    return this.prisma.providerCredential.upsert({
      where: { provider: data.provider },
      create: {
        provider: data.provider,
        apiKey: data.apiKey,
        baseUrl: data.baseUrl ?? null,
        isDefault: data.isDefault ?? false,
        enabled: data.enabled ?? true,
      },
      update: {
        apiKey: data.apiKey,
        ...(data.baseUrl !== undefined && { baseUrl: data.baseUrl }),
        ...(data.isDefault !== undefined && { isDefault: data.isDefault }),
        ...(data.enabled !== undefined && { enabled: data.enabled }),
      },
    });
  }

  async deleteCredential(id: string) {
    return this.prisma.providerCredential.delete({ where: { id } });
  }

  async resolveModel(modelType: string, modelSize: string) {
    // Find enabled mappings for the given type+size, prefer isDefault
    const mappings = await this.prisma.modelMapping.findMany({
      where: {
        modelType: modelType as ModelType,
        modelSize: modelSize as ModelSize,
        enabled: true,
      },
      orderBy: { isDefault: 'desc' },
    });

    if (mappings.length === 0) {
      return null;
    }

    // Return the default one if it exists, otherwise the first enabled one
    return mappings[0];
  }

  async getCredential(provider: string) {
    return this.prisma.providerCredential.findUnique({
      where: { provider },
    });
  }

  // ─── Marketplace Admin ────────────────────────────────────────────────

  async listPendingAgents() {
    return this.prisma.agent.findMany({
      where: { publishStatus: 'PENDING_REVIEW' },
      orderBy: { createdAt: 'asc' },
      include: {
        tenant: {
          select: { id: true, name: true },
        },
        creator: {
          select: { id: true, name: true, email: true },
        },
        _count: {
          select: { tools: true, variables: true },
        },
      },
    });
  }

  async approveAgent(agentId: string) {
    return this.prisma.agent.update({
      where: { id: agentId },
      data: {
        publishStatus: 'PUBLISHED',
        publishedAt: new Date(),
      },
    });
  }

  async rejectAgent(agentId: string, _reason?: string) {
    return this.prisma.agent.update({
      where: { id: agentId },
      data: {
        publishStatus: 'REJECTED',
      },
    });
  }

  async featureAgent(agentId: string) {
    const agent = await this.prisma.agent.findUnique({
      where: { id: agentId },
    });

    return this.prisma.agent.update({
      where: { id: agentId },
      data: {
        publishStatus: 'FEATURED',
        publishedAt: agent?.publishedAt ?? new Date(),
      },
    });
  }
}
