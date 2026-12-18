import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { TRPCError } from '@trpc/server';
import { ConfigService } from '@nestjs/config';
import { getPublicApiUrl } from '../../config/url.utils';

const errorMessages = {
  configNotFound: {
    en: 'Twilio WhatsApp configuration not found',
    pt: 'Configuração do Twilio WhatsApp não encontrada',
  },
  saveFailed: {
    en: 'Failed to save Twilio WhatsApp configuration',
    pt: 'Falha ao salvar configuração do Twilio WhatsApp',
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
export class TwilioWhatsAppService {
  private readonly logger = new Logger(TwilioWhatsAppService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
  ) { }

  async getConfig(tenantId: string, lang: 'pt' | 'en' = 'en') {
    try {
      const config = await (this.prisma as any).twilioWhatsAppConnection.findUnique({
        where: { tenantId },
      });

      // If no tenant config, or if tenant config lacks credentials, check for global env vars
      if (config) {
        if (!config.accountSid) {
          config.accountSid = this.configService.get<string>('TWILIO_ACCOUNT_SID') || '';
        }
        // Never return real auth token if it comes from env
        if (!config.authToken) {
          // We can indicate it's set globally
          config.authToken = this.configService.get<string>('TWILIO_AUTH_TOKEN') ? '********' : '';
        }
      }

      return config;
    } catch (error) {
      this.logger.error('[TwilioWhatsAppService] Error fetching config', error instanceof Error ? error.stack : error);
      throw new TRPCError({
        code: 'INTERNAL_SERVER_ERROR',
        message: errorMessages.configNotFound[lang],
      });
    }
  }

  async saveConfig(
    tenantId: string,
    accountSid: string | undefined, // Made optional
    authToken: string | undefined, // Made optional
    fromNumber: string,
    lang: 'pt' | 'en' = 'en',
  ) {
    try {
      const existingConfig = await (this.prisma as any).twilioWhatsAppConnection.findUnique({
        where: { tenantId },
      });

      const data: any = {
        fromNumber,
        updatedAt: new Date(),
      };

      if (accountSid !== undefined) data.accountSid = accountSid;
      if (authToken !== undefined) data.authToken = authToken;

      if (existingConfig) {
        return await (this.prisma as any).twilioWhatsAppConnection.update({
          where: { tenantId },
          data,
        });
      }

      return await (this.prisma as any).twilioWhatsAppConnection.create({
        data: {
          tenantId,
          ...data,
          active: false,
        },
      });
    } catch (error) {
      this.logger.error('[TwilioWhatsAppService] Error saving config', error instanceof Error ? error.stack : error);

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
      const config = await (this.prisma as any).twilioWhatsAppConnection.findUnique({
        where: { tenantId },
      });

      if (!config) {
        throw new TRPCError({
          code: 'NOT_FOUND',
          message: errorMessages.configNotFound[lang],
        });
      }

      const apiUrl = getPublicApiUrl(this.configService);
      // Use GLOBAL webhook URL
      const webhookUrl = `${apiUrl}/webhooks/twilio/whatsapp/global`;

      await (this.prisma as any).twilioWhatsAppConnection.update({
        where: { tenantId },
        data: {
          webhookUrl, // Storing global URL for reference, though logic will depend on routing
          active: true,
          updatedAt: new Date(),
        },
      });

      return { success: true, webhookUrl, message: successMessages.webhookActivated[lang] };
    } catch (error) {
      this.logger.error('[TwilioWhatsAppService] Error activating webhook', error instanceof Error ? error.stack : error);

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
      const config = await (this.prisma as any).twilioWhatsAppConnection.findUnique({
        where: { tenantId },
      });

      if (!config) {
        throw new TRPCError({
          code: 'NOT_FOUND',
          message: errorMessages.configNotFound[lang],
        });
      }

      await (this.prisma as any).twilioWhatsAppConnection.update({
        where: { tenantId },
        data: {
          webhookUrl: null,
          active: false,
          updatedAt: new Date(),
        },
      });

      return { success: true, webhookUrl: null, message: successMessages.webhookDeactivated[lang] };
    } catch (error) {
      this.logger.error('[TwilioWhatsAppService] Error deactivating webhook', error instanceof Error ? error.stack : error);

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
      const connections = await (this.prisma as any).twilioWhatsAppConnection.findMany({
        where: { active: true },
      });

      if (connections.length === 0) {
        this.logger.log('[TwilioWhatsAppService] No active Twilio WhatsApp connections to synchronize');
        return;
      }

      this.logger.log(`[TwilioWhatsAppService] Synchronizing ${connections.length} Twilio WhatsApp webhooks`);

      for (const connection of connections) {
        const webhookUrl = `${apiUrl}/webhooks/twilio/whatsapp/${connection.tenantId}`;

        await (this.prisma as any).twilioWhatsAppConnection.update({
          where: { id: connection.id },
          data: {
            webhookUrl,
            updatedAt: new Date(),
            active: true,
          },
        });

        this.logger.log(
          `[TwilioWhatsAppService] Webhook synchronized for tenant ${connection.tenantId} -> ${webhookUrl}`,
        );
      }
    } catch (error) {
      this.logger.error(
        '[TwilioWhatsAppService] Failed to synchronize active Twilio WhatsApp webhooks',
        error instanceof Error ? error.stack : error,
      );
    }
  }

  async getTenantIdByFromNumber(fromNumber: string): Promise<string | null> {
    try {
      const connection = await (this.prisma as any).twilioWhatsAppConnection.findFirst({
        where: {
          fromNumber,
        },
        select: { tenantId: true },
      });

      return connection?.tenantId || null;
    } catch (error) {
      this.logger.error(`[TwilioWhatsAppService] Error finding tenant by number ${fromNumber}:`, error);
      return null;
    }
  }
}
