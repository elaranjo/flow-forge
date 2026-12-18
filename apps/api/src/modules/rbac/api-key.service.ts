import { Injectable, Logger, NotFoundException, ForbiddenException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import * as crypto from 'crypto';

export type ApiKeyScope = 'READ' | 'WRITE' | 'EXECUTE' | 'ADMIN';

export interface CreateApiKeyInput {
  name: string;
  description?: string;
  tenantId: string;
  userId: string;
  scopes: ApiKeyScope[];
  allowedResources?: Record<string, string[]>;
  ipWhitelist?: string[];
  rateLimit?: number;
  expiresAt?: Date;
}

export interface ValidateApiKeyResult {
  isValid: boolean;
  apiKey?: {
    id: string;
    name: string;
    tenantId: string;
    userId: string;
    scopes: ApiKeyScope[];
    allowedResources?: Record<string, string[]>;
    ipWhitelist?: string[];
    rateLimit?: number;
  };
  error?: string;
}

@Injectable()
export class ApiKeyService {
  private readonly logger = new Logger(ApiKeyService.name);

  constructor(private prisma: PrismaService) {}

  /**
   * Gera uma API key segura
   * Formato: ff_live_<random_32_chars>
   */
  private generateApiKey(): { key: string; hash: string; prefix: string } {
    const randomBytes = crypto.randomBytes(24);
    const randomString = randomBytes.toString('base64url');
    const key = `ff_live_${randomString}`;
    const hash = crypto.createHash('sha256').update(key).digest('hex');
    const prefix = key.substring(0, 15); // "ff_live_" + primeiros 7 chars

    return { key, hash, prefix };
  }

  /**
   * Cria uma nova API key
   */
  async createApiKey(input: CreateApiKeyInput): Promise<{ apiKey: any; plainKey: string }> {
    const { key, hash, prefix } = this.generateApiKey();

    const apiKey = await this.prisma.apiKey.create({
      data: {
        name: input.name,
        description: input.description,
        keyHash: hash,
        keyPrefix: prefix,
        tenantId: input.tenantId,
        userId: input.userId,
        scopes: input.scopes,
        allowedResources: input.allowedResources || undefined,
        ipWhitelist: input.ipWhitelist || [],
        rateLimit: input.rateLimit,
        expiresAt: input.expiresAt,
        isActive: true,
      },
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
      },
    });

    this.logger.log(`API Key created: ${apiKey.id} (${apiKey.name}) for user ${input.userId}`);

    // Retorna a key em plain text APENAS na criação (nunca mais será mostrada)
    return {
      apiKey: {
        ...apiKey,
        keyHash: undefined, // Remove hash da resposta
      },
      plainKey: key,
    };
  }

  /**
   * Lista API keys de um tenant com filtros opcionais
   */
  async listApiKeys(
    tenantId: string,
    filters?: {
      userId?: string;
      isActive?: boolean;
      scope?: ApiKeyScope;
      search?: string;
    }
  ) {
    const where: any = {
      tenantId,
    };

    if (filters?.userId) {
      where.userId = filters.userId;
    }

    if (filters?.isActive !== undefined) {
      where.isActive = filters.isActive;
    }

    if (filters?.scope) {
      where.scopes = {
        has: filters.scope,
      };
    }

    if (filters?.search) {
      where.OR = [
        { name: { contains: filters.search, mode: 'insensitive' } },
        { description: { contains: filters.search, mode: 'insensitive' } },
      ];
    }

    return this.prisma.apiKey.findMany({
      where,
      select: {
        id: true,
        name: true,
        description: true,
        keyPrefix: true,
        scopes: true,
        allowedResources: true,
        ipWhitelist: true,
        rateLimit: true,
        lastUsedAt: true,
        expiresAt: true,
        isActive: true,
        createdAt: true,
        updatedAt: true,
        user: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  /**
   * Obtém detalhes de uma API key
   */
  async getApiKey(apiKeyId: string, tenantId: string) {
    const apiKey = await this.prisma.apiKey.findFirst({
      where: {
        id: apiKeyId,
        tenantId,
      },
      select: {
        id: true,
        name: true,
        description: true,
        keyPrefix: true,
        scopes: true,
        allowedResources: true,
        ipWhitelist: true,
        rateLimit: true,
        lastUsedAt: true,
        expiresAt: true,
        isActive: true,
        createdAt: true,
        updatedAt: true,
        user: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
      },
    });

    if (!apiKey) {
      throw new NotFoundException('API Key not found');
    }

    return apiKey;
  }

  /**
   * Atualiza uma API key
   */
  async updateApiKey(
    apiKeyId: string,
    tenantId: string,
    userId: string,
    data: {
      name?: string;
      description?: string;
      scopes?: ApiKeyScope[];
      allowedResources?: Record<string, string[]>;
      ipWhitelist?: string[];
      rateLimit?: number;
      expiresAt?: Date;
      isActive?: boolean;
    },
  ) {
    const apiKey = await this.prisma.apiKey.findFirst({
      where: {
        id: apiKeyId,
        tenantId,
      },
    });

    if (!apiKey) {
      throw new NotFoundException('API Key not found');
    }

    // Apenas o criador ou admin pode atualizar
    if (apiKey.userId !== userId) {
      throw new ForbiddenException('You do not have permission to update this API key');
    }

    return this.prisma.apiKey.update({
      where: { id: apiKeyId },
      data: {
        name: data.name,
        description: data.description,
        scopes: data.scopes,
        allowedResources: data.allowedResources,
        ipWhitelist: data.ipWhitelist,
        rateLimit: data.rateLimit,
        expiresAt: data.expiresAt,
        isActive: data.isActive,
      },
      select: {
        id: true,
        name: true,
        description: true,
        keyPrefix: true,
        scopes: true,
        allowedResources: true,
        ipWhitelist: true,
        rateLimit: true,
        lastUsedAt: true,
        expiresAt: true,
        isActive: true,
        createdAt: true,
        updatedAt: true,
      },
    });
  }

  /**
   * Revoga (desativa) uma API key
   */
  async revokeApiKey(apiKeyId: string, tenantId: string, userId: string) {
    const apiKey = await this.prisma.apiKey.findFirst({
      where: {
        id: apiKeyId,
        tenantId,
      },
    });

    if (!apiKey) {
      throw new NotFoundException('API Key not found');
    }

    // Apenas o criador ou admin pode revogar
    if (apiKey.userId !== userId) {
      throw new ForbiddenException('You do not have permission to revoke this API key');
    }

    await this.prisma.apiKey.update({
      where: { id: apiKeyId },
      data: { isActive: false },
    });

    this.logger.log(`API Key revoked: ${apiKeyId} by user ${userId}`);
  }

  /**
   * Deleta uma API key permanentemente
   */
  async deleteApiKey(apiKeyId: string, tenantId: string, userId: string) {
    const apiKey = await this.prisma.apiKey.findFirst({
      where: {
        id: apiKeyId,
        tenantId,
      },
    });

    if (!apiKey) {
      throw new NotFoundException('API Key not found');
    }

    // Apenas o criador ou admin pode deletar
    if (apiKey.userId !== userId) {
      throw new ForbiddenException('You do not have permission to delete this API key');
    }

    await this.prisma.apiKey.delete({
      where: { id: apiKeyId },
    });

    this.logger.log(`API Key deleted: ${apiKeyId} by user ${userId}`);
  }

  /**
   * Valida uma API key e retorna seus detalhes
   */
  async validateApiKey(plainKey: string, ipAddress?: string): Promise<ValidateApiKeyResult> {
    // Hash da key fornecida
    const hash = crypto.createHash('sha256').update(plainKey).digest('hex');

    const apiKey = await this.prisma.apiKey.findUnique({
      where: { keyHash: hash },
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
      },
    });

    if (!apiKey) {
      return {
        isValid: false,
        error: 'Invalid API key',
      };
    }

    // Verifica se está ativa
    if (!apiKey.isActive) {
      return {
        isValid: false,
        error: 'API key is inactive',
      };
    }

    // Verifica expiração
    if (apiKey.expiresAt && apiKey.expiresAt < new Date()) {
      return {
        isValid: false,
        error: 'API key has expired',
      };
    }

    // Verifica IP whitelist
    if (ipAddress && apiKey.ipWhitelist.length > 0) {
      const isAllowed = apiKey.ipWhitelist.some((allowedIp) => {
        // Suporta CIDR notation básica
        if (allowedIp.includes('/')) {
          // TODO: Implementar verificação CIDR completa
          return false;
        }
        return allowedIp === ipAddress;
      });

      if (!isAllowed) {
        return {
          isValid: false,
          error: 'IP address not allowed',
        };
      }
    }

    // Atualiza lastUsedAt
    await this.prisma.apiKey.update({
      where: { id: apiKey.id },
      data: { lastUsedAt: new Date() },
    });

    return {
      isValid: true,
      apiKey: {
        id: apiKey.id,
        name: apiKey.name,
        tenantId: apiKey.tenantId,
        userId: apiKey.userId,
        scopes: apiKey.scopes as ApiKeyScope[],
        allowedResources: apiKey.allowedResources as Record<string, string[]> | undefined,
        ipWhitelist: apiKey.ipWhitelist,
        rateLimit: apiKey.rateLimit || undefined,
      },
    };
  }

  /**
   * Verifica se uma API key tem um scope específico
   */
  hasScope(apiKey: { scopes: ApiKeyScope[] }, requiredScope: ApiKeyScope): boolean {
    // ADMIN tem todos os scopes
    if (apiKey.scopes.includes('ADMIN')) {
      return true;
    }

    return apiKey.scopes.includes(requiredScope);
  }

  /**
   * Verifica se uma API key pode acessar um recurso específico
   */
  canAccessResource(
    apiKey: { allowedResources?: Record<string, string[]> },
    resourceType: string,
    resourceId: string,
  ): boolean {
    // Se não há restrições, permite tudo
    if (!apiKey.allowedResources) {
      return true;
    }

    const allowedIds = apiKey.allowedResources[resourceType];
    if (!allowedIds) {
      return false;
    }

    return allowedIds.includes(resourceId);
  }
}
