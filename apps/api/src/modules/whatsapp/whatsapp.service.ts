import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { TRPCError } from '@trpc/server';
import { ConfigService } from '@nestjs/config';
import { getPublicApiUrl } from '../../config/url.utils';

const errorMessages = {
  configNotFound: {
    en: 'WhatsApp configuration not found',
    pt: 'Configuração do WhatsApp não encontrada',
  },
  saveFailed: {
    en: 'Failed to save WhatsApp configuration',
    pt: 'Falha ao salvar configuração do WhatsApp',
  },
  webhookSetupFailed: {
    en: 'Failed to activate webhook',
    pt: 'Falha ao ativar webhook',
  },
  webhookDeleteFailed: {
    en: 'Failed to deactivate webhook',
    pt: 'Falha ao desativar webhook',
  },
};

const successMessages = {
  webhookActivated: {
    en: 'Webhook activated successfully',
    pt: 'Webhook ativado com sucesso',
  },
  webhookDeactivated: {
    en: 'Webhook deactivated successfully',
    pt: 'Webhook desativado com sucesso',
  },
};

@Injectable()
export class WhatsAppService {
  private readonly logger = new Logger(WhatsAppService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
  ) {}

  async getConfig(tenantId: string, lang: 'pt' | 'en' = 'en') {
    try {
      const config = await (this.prisma as any).whatsAppConnection.findUnique({
        where: { tenantId },
      });

      return config;
    } catch (error) {
      this.logger.error('[WhatsAppService] Error fetching config', error instanceof Error ? error.stack : error);
      throw new TRPCError({
        code: 'INTERNAL_SERVER_ERROR',
        message: errorMessages.configNotFound[lang],
      });
    }
  }

  async saveConfig(
    tenantId: string,
    accessToken: string,
    phoneNumberId: string,
    businessAccountId?: string,
    lang: 'pt' | 'en' = 'en',
  ) {
    try {
      const existingConfig = await (this.prisma as any).whatsAppConnection.findUnique({
        where: { tenantId },
      });

      if (existingConfig) {
        return await (this.prisma as any).whatsAppConnection.update({
          where: { tenantId },
          data: {
            accessToken,
            phoneNumberId,
            businessAccountId: businessAccountId ?? null,
            updatedAt: new Date(),
          },
        });
      }

      return await (this.prisma as any).whatsAppConnection.create({
        data: {
          tenantId,
          accessToken,
          phoneNumberId,
          businessAccountId: businessAccountId ?? null,
          active: false,
        },
      });
    } catch (error) {
      this.logger.error('[WhatsAppService] Error saving config', error instanceof Error ? error.stack : error);

      if (error instanceof TRPCError) {
        throw error;
      }

      throw new TRPCError({
        code: 'INTERNAL_SERVER_ERROR',
        message: errorMessages.saveFailed[lang],
      });
    }
  }

  async activateWebhook(tenantId: string, lang: 'pt' | 'en' = 'en') {
    try {
      const config = await (this.prisma as any).whatsAppConnection.findUnique({
        where: { tenantId },
      });

      if (!config) {
        throw new TRPCError({
          code: 'NOT_FOUND',
          message: errorMessages.configNotFound[lang],
        });
      }

      const apiUrl = getPublicApiUrl(this.configService);
      const webhookUrl = `${apiUrl}/webhooks/whatsapp/${tenantId}`;

      await (this.prisma as any).whatsAppConnection.update({
        where: { tenantId },
        data: {
          webhookUrl,
          active: true,
          updatedAt: new Date(),
        },
      });

      return {
        success: true,
        webhookUrl,
        message: successMessages.webhookActivated[lang],
      };
    } catch (error) {
      this.logger.error('[WhatsAppService] Error activating webhook', error instanceof Error ? error.stack : error);

      if (error instanceof TRPCError) {
        throw error;
      }

      throw new TRPCError({
        code: 'INTERNAL_SERVER_ERROR',
        message: errorMessages.webhookSetupFailed[lang],
      });
    }
  }

  async deactivateWebhook(tenantId: string, lang: 'pt' | 'en' = 'en') {
    try {
      const config = await (this.prisma as any).whatsAppConnection.findUnique({
        where: { tenantId },
      });

      if (!config) {
        throw new TRPCError({
          code: 'NOT_FOUND',
          message: errorMessages.configNotFound[lang],
        });
      }

      await (this.prisma as any).whatsAppConnection.update({
        where: { tenantId },
        data: {
          webhookUrl: null,
          active: false,
          updatedAt: new Date(),
        },
      });

      return {
        success: true,
        webhookUrl: null,
        message: successMessages.webhookDeactivated[lang],
      };
    } catch (error) {
      this.logger.error('[WhatsAppService] Error deactivating webhook', error instanceof Error ? error.stack : error);

      if (error instanceof TRPCError) {
        throw error;
      }

      throw new TRPCError({
        code: 'INTERNAL_SERVER_ERROR',
        message: errorMessages.webhookDeleteFailed[lang],
      });
    }
  }

  async synchronizeActiveWebhooks(): Promise<void> {
    try {
      const apiUrl = getPublicApiUrl(this.configService);
      const connections = await (this.prisma as any).whatsAppConnection.findMany({
        where: { active: true },
      });

      if (connections.length === 0) {
        this.logger.log('[WhatsAppService] No active WhatsApp connections to synchronize');
        return;
      }

      this.logger.log(`[WhatsAppService] Synchronizing ${connections.length} WhatsApp webhooks`);

      for (const connection of connections) {
        const webhookUrl = `${apiUrl}/webhooks/whatsapp/${connection.tenantId}`;

        await (this.prisma as any).whatsAppConnection.update({
          where: { id: connection.id },
          data: {
            webhookUrl,
            updatedAt: new Date(),
            active: true,
          },
        });

        this.logger.log(
          `[WhatsAppService] Webhook synchronized for tenant ${connection.tenantId} -> ${webhookUrl}`,
        );
      }
    } catch (error) {
      this.logger.error(
        '[WhatsAppService] Failed to synchronize active WhatsApp webhooks',
        error instanceof Error ? error.stack : error,
      );
    }
  }
}
