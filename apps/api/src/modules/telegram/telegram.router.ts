import { Logger } from '@nestjs/common';
import { createTRPCRouter, protectedProcedure, publicProcedure } from '../../trpc/trpc';
import { TelegramService } from './telegram.service';
import {
  TelegramConfigOutputSchema,
  SaveTelegramConfigInputSchema,
  WebhookOperationOutputSchema,
  ActivateWebhookCliInputSchema,
} from './telegram-router.types';

const logger = new Logger('TelegramRouter');

/**
 * Cria o router TRPC para gerenciar configurações do Telegram bot
 * @param telegramService Instância do TelegramService
 * @returns Router TRPC configurado
 */
export const createTelegramRouter = (telegramService: TelegramService) => {
  return createTRPCRouter({
    /**
     * Obtém a configuração do Telegram para o tenant atual
     * Não requer input explícito, usa apenas o tenant do contexto
     */
    getConfig: protectedProcedure
      .output(TelegramConfigOutputSchema.nullable())
      .query(async ({ ctx }) => {
        // Validar tenant no contexto
        if (!ctx.tenant) {
          throw new Error('Tenant not found in context');
        }

        const lang = ctx.user?.language === 'pt' ? 'pt' : 'en';
        const config = await telegramService.getConfig(ctx.tenant.id, lang);

        return config;
      }),

    /**
     * Salva a configuração do Telegram (bot token)
     */
    saveConfig: protectedProcedure
      .input(SaveTelegramConfigInputSchema)
      .output(TelegramConfigOutputSchema)
      .mutation(async ({ ctx, input }) => {
        // Validar tenant no contexto
        if (!ctx.tenant) {
          throw new Error('Tenant not found in context');
        }

        const lang = ctx.user?.language === 'pt' ? 'pt' : 'en';
        const config = await telegramService.saveConfig(
          ctx.tenant.id,
          input.botToken,
          lang,
        );

        // Tentar ativar o webhook automaticamente após salvar a configuração
        try {
          await telegramService.activateWebhook(ctx.tenant.id, lang);
        } catch (error) {
          // Não falhar a mutação se a ativação do webhook der erro;
          // o tenant ainda pode tentar ativar manualmente depois.
          logger.error('[TelegramRouter] Failed to auto-activate webhook after saveConfig', error instanceof Error ? error.stack : error);
        }

        return config;
      }),

    /**
     * Ativa o webhook do Telegram
     * Não requer input explícito, usa apenas o tenant do contexto
     */
    activateWebhook: protectedProcedure
      .output(WebhookOperationOutputSchema)
      .mutation(async ({ ctx }) => {
        // Validar tenant no contexto
        if (!ctx.tenant) {
          throw new Error('Tenant not found in context');
        }

        const lang = ctx.user?.language === 'pt' ? 'pt' : 'en';
        const result = await telegramService.activateWebhook(ctx.tenant.id, lang);

        return result;
      }),

    /**
     * Desativa o webhook do Telegram
     * Não requer input explícito, usa apenas o tenant do contexto
     */
    deactivateWebhook: protectedProcedure
      .output(WebhookOperationOutputSchema)
      .mutation(async ({ ctx }) => {
        // Validar tenant no contexto
        if (!ctx.tenant) {
          throw new Error('Tenant not found in context');
        }

        const lang = ctx.user?.language === 'pt' ? 'pt' : 'en';
        const result = await telegramService.deactivateWebhook(ctx.tenant.id, lang);

        return result;
      }),

    /**
     * Endpoint público para ativar webhook via CLI/script
     * Protegido por um segredo específico de cada tenant (botToken armazenado no banco)
     */
    activateWebhookFromCli: publicProcedure
      .input(ActivateWebhookCliInputSchema)
      .output(WebhookOperationOutputSchema)
      .mutation(async ({ input }) => {
        const { tenantId, secret } = input;

        const lang: 'pt' | 'en' = 'en';

        // Buscar configuração do Telegram para o tenant
        const config = await telegramService.getConfig(tenantId, lang);

        if (!config) {
          throw new Error('Telegram configuration not found for tenant');
        }

        // Validar segredo usando o botToken armazenado no banco
        if (secret !== config.botToken) {
          throw new Error('Invalid secret for Telegram webhook activation for this tenant');
        }

        const result = await telegramService.activateWebhook(tenantId, lang);

        return result;
      }),
  });
};
