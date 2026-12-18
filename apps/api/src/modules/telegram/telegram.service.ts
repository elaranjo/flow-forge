import { Injectable, Logger } from '@nestjs/common';
import * as crypto from 'crypto';
import { PrismaService } from '../../prisma/prisma.service';
import { TRPCError } from '@trpc/server';
import { ConfigService } from '@nestjs/config';
import { getPublicApiUrl } from '../../config/url.utils';

/**
 * Mensagens de erro traduzidas
 */
const errorMessages = {
  configNotFound: {
    en: 'Telegram configuration not found',
    pt: 'Configuração do Telegram não encontrada',
  },
  invalidBotToken: {
    en: 'Invalid bot token',
    pt: 'Token do bot inválido',
  },
  telegramApiError: {
    en: 'Error communicating with Telegram API',
    pt: 'Erro ao comunicar com a API do Telegram',
  },
  webhookSetupFailed: {
    en: 'Failed to setup webhook',
    pt: 'Falha ao configurar webhook',
  },
  webhookDeleteFailed: {
    en: 'Failed to delete webhook',
    pt: 'Falha ao remover webhook',
  },
  saveFailed: {
    en: 'Failed to save Telegram configuration',
    pt: 'Falha ao salvar configuração do Telegram',
  },
};

/**
 * Mensagens de sucesso traduzidas
 */
const successMessages = {
  configSaved: {
    en: 'Telegram configuration saved successfully',
    pt: 'Configuração do Telegram salva com sucesso',
  },
  webhookActivated: {
    en: 'Webhook activated successfully',
    pt: 'Webhook ativado com sucesso',
  },
  webhookDeactivated: {
    en: 'Webhook deactivated successfully',
    pt: 'Webhook desativado com sucesso',
  },
};

/**
 * Service para gerenciar configurações do Telegram bot
 */
@Injectable()
export class TelegramService {
  private readonly telegramApiUrl = process.env.TELEGRAM_API_BASE_URL || 'http://localhost:4010';
  private readonly logger = new Logger(TelegramService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
  ) {}

  /**
   * Obtém a configuração do Telegram para o tenant
   * @param tenantId ID do tenant
   * @param lang Idioma para mensagens de erro
   * @returns Configuração do Telegram ou null
   */
  async getConfig(tenantId: string, lang: 'pt' | 'en' = 'en') {
    try {
      const config = await this.prisma.telegramConnection.findFirst({
        where: { tenantId },
      });

      return config;
    } catch (error) {
      this.logger.error('[TelegramService] Error fetching config', error instanceof Error ? error.stack : error);
      throw new TRPCError({
        code: 'INTERNAL_SERVER_ERROR',
        message: errorMessages.configNotFound[lang],
      });
    }
  }

  /**
   * Reativa webhooks marcados como ativos no banco ao iniciar a API
   */
  async synchronizeActiveWebhooks(): Promise<void> {
    try {
      const apiUrl =
        this.configService.get<string>('TELEGRAM_HOOK_URL') ||
        getPublicApiUrl(this.configService);
      const connections = await this.prisma.telegramConnection.findMany({
        where: { active: true },
      });

      if (connections.length === 0) {
        this.logger.log('[TelegramService] No active telegram connections to synchronize');
        return;
      }

      this.logger.log(`[TelegramService] Synchronizing ${connections.length} Telegram webhooks`);

      for (const connection of connections) {
        // Use agent-specific webhook URL if agentId exists, otherwise use legacy tenant-wide URL
        const webhookUrl = connection.agentId
          ? `${apiUrl}/webhooks/telegram/${connection.tenantId}/${connection.agentId}`
          : `${apiUrl}/webhooks/telegram/${connection.tenantId}`;

        try {
          const success = await this.setTelegramWebhook(
            connection.botToken,
            webhookUrl,
            connection.id,
            connection.secretToken,
          );

          if (success) {
            await this.prisma.telegramConnection.update({
              where: { id: connection.id },
              data: {
                webhookUrl,
                updatedAt: new Date(),
                active: true,
              },
            });

            this.logger.log(
              `[TelegramService] Webhook synchronized for tenant ${connection.tenantId} -> ${webhookUrl}`,
            );
          } else {
            this.logger.warn(
              `[TelegramService] Failed to synchronize webhook for tenant ${connection.tenantId}; Telegram API returned failure`,
            );
          }
        } catch (error) {
          this.logger.error(
            `[TelegramService] Error synchronizing webhook for tenant ${connection.tenantId}`,
            error instanceof Error ? error.stack : error,
          );
        }
      }
    } catch (error) {
      this.logger.error(
        '[TelegramService] Failed to synchronize active Telegram webhooks',
        error instanceof Error ? error.stack : error,
      );
    }
  }

  /**
   * Salva a configuração do Telegram
   * @param tenantId ID do tenant
   * @param botToken Token do bot
   * @param lang Idioma para mensagens
   * @returns Configuração salva
   */
  async saveConfig(
    tenantId: string,
    botToken: string,
    lang: 'pt' | 'en' = 'en',
  ) {
    try {
      // Validar token do bot (formato básico)
      if (!this.isValidBotToken(botToken)) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: errorMessages.invalidBotToken[lang],
        });
      }

      // Verificar se já existe configuração
      const existingConfig = await this.prisma.telegramConnection.findFirst({
        where: { tenantId },
      });

      let config;
      if (existingConfig) {
        // Atualizar configuração existente
        config = await this.prisma.telegramConnection.update({
          where: { id: existingConfig.id },
          data: {
            botToken,
            updatedAt: new Date(),
          },
        });
      } else {
        // Criar nova configuração
        config = await this.prisma.telegramConnection.create({
          data: {
            tenantId,
            botToken,
            active: false, // Inicia desativado até configurar webhook
          },
        });
      }

      return config;
    } catch (error) {
      this.logger.error('[TelegramService] Error saving config', error instanceof Error ? error.stack : error);
      
      if (error instanceof TRPCError) {
        throw error;
      }

      throw new TRPCError({
        code: 'INTERNAL_SERVER_ERROR',
        message: errorMessages.saveFailed[lang],
      });
    }
  }

  /**
   * Ativa o webhook do Telegram
   * @param tenantId ID do tenant
   * @param lang Idioma para mensagens
   * @returns Resultado da operação
   */
  async activateWebhook(tenantId: string, lang: 'pt' | 'en' = 'en') {
    try {
      // Buscar configuração
      const config = await this.prisma.telegramConnection.findFirst({
        where: { tenantId },
      });

      if (!config) {
        throw new TRPCError({
          code: 'NOT_FOUND',
          message: errorMessages.configNotFound[lang],
        });
      }

      // Gerar URL do webhook
      const apiUrl = getPublicApiUrl(this.configService);
      const webhookUrl = `${apiUrl}/webhooks/telegram/${tenantId}`;

      // Configurar webhook na API do Telegram
      const success = await this.setTelegramWebhook(
        config.botToken,
        webhookUrl,
        config.id,
        config.secretToken,
      );

      if (!success) {
        throw new TRPCError({
          code: 'INTERNAL_SERVER_ERROR',
          message: errorMessages.webhookSetupFailed[lang],
        });
      }

      // Atualizar configuração no banco
      await this.prisma.telegramConnection.update({
        where: { id: config.id },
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
      this.logger.error('[TelegramService] Error activating webhook', error instanceof Error ? error.stack : error);
      
      if (error instanceof TRPCError) {
        throw error;
      }

      throw new TRPCError({
        code: 'INTERNAL_SERVER_ERROR',
        message: errorMessages.webhookSetupFailed[lang],
      });
    }
  }

  /**
   * Desativa o webhook do Telegram
   * @param tenantId ID do tenant
   * @param lang Idioma para mensagens
   * @returns Resultado da operação
   */
  async deactivateWebhook(tenantId: string, lang: 'pt' | 'en' = 'en') {
    try {
      // Buscar configuração
      const config = await this.prisma.telegramConnection.findFirst({
        where: { tenantId },
      });

      if (!config) {
        throw new TRPCError({
          code: 'NOT_FOUND',
          message: errorMessages.configNotFound[lang],
        });
      }

      // Remover webhook na API do Telegram
      const success = await this.deleteTelegramWebhook(config.botToken);

      if (!success) {
        throw new TRPCError({
          code: 'INTERNAL_SERVER_ERROR',
          message: errorMessages.webhookDeleteFailed[lang],
        });
      }

      // Atualizar configuração no banco
      await this.prisma.telegramConnection.update({
        where: { id: config.id },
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
      this.logger.error('[TelegramService] Error deactivating webhook', error instanceof Error ? error.stack : error);
      
      if (error instanceof TRPCError) {
        throw error;
      }

      throw new TRPCError({
        code: 'INTERNAL_SERVER_ERROR',
        message: errorMessages.webhookDeleteFailed[lang],
      });
    }
  }

  /**
   * Valida formato básico do token do bot
   * @param token Token a validar
   * @returns True se válido
   */
  private isValidBotToken(token: string): boolean {
    // Formato esperado: 123456789:ABCdefGHIjklMNOpqrsTUVwxyz
    const tokenRegex = /^\d+:[A-Za-z0-9_-]+$/;
    return tokenRegex.test(token);
  }

  /**
   * Configura webhook na API do Telegram
   *
   * O `secret_token` é obrigatório para validar a autenticidade dos webhooks
   * recebidos (task 4.3). Se nenhum token estiver configurado na conexão, um
   * novo é gerado e persistido para uso futuro na validação.
   *
   * @param botToken Token do bot
   * @param webhookUrl URL do webhook
   * @param connectionId ID da conexão para persistir o secret_token (opcional)
   * @returns True se sucesso
   */
  private async setTelegramWebhook(
    botToken: string,
    webhookUrl: string,
    connectionId?: string,
    existingSecretToken?: string | null,
  ): Promise<boolean> {
    try {
      const url = `${this.telegramApiUrl}/bot${botToken}/setWebhook`;

      // Gera um secret token se ainda não existir
      const secretToken =
        existingSecretToken || crypto.randomBytes(32).toString('hex');

      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          url: webhookUrl,
          allowed_updates: ['message', 'callback_query'],
          secret_token: secretToken,
        }),
      });

      const data = await response.json();

      if (!data.ok) {
        this.logger.error('[TelegramService] Telegram API error setting webhook', {
          description: data.description,
        });
        return false;
      }

      // Persiste o secret_token para validação futura dos webhooks
      if (connectionId) {
        await this.prisma.telegramConnection.update({
          where: { id: connectionId },
          data: { secretToken, updatedAt: new Date() },
        });
      }

      return true;
    } catch (error) {
      this.logger.error('[TelegramService] Error setting webhook', error instanceof Error ? error.stack : error);
      return false;
    }
  }

  /**
   * Remove webhook da API do Telegram
   * @param botToken Token do bot
   * @returns True se sucesso
   */
  private async deleteTelegramWebhook(botToken: string): Promise<boolean> {
    try {
      const url = `${this.telegramApiUrl}/bot${botToken}/deleteWebhook`;
      
      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
      });

      const data = await response.json();
      return data.ok === true;
    } catch (error) {
      this.logger.error('[TelegramService] Error deleting webhook', error instanceof Error ? error.stack : error);
      return false;
    }
  }
}
