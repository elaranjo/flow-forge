import { Logger } from '@nestjs/common';
import { createTRPCRouter, protectedProcedure, publicProcedure } from '../../trpc/trpc';
import { WhatsAppService } from './whatsapp.service';
import {
  WhatsAppConfigOutputSchema,
  SaveWhatsAppConfigInputSchema,
  WebhookOperationOutputSchema,
  ActivateWebhookCliInputSchema,
  SendTestMessageInputSchema,
  SendTestMessageOutputSchema,
} from './whatsapp-router.types';
import { WhatsAppConnector } from './whatsapp.connector';

const logger = new Logger('WhatsAppRouter');

export const createWhatsAppRouter = (
  whatsAppService: WhatsAppService,
  whatsAppConnector: WhatsAppConnector,
) => {
  return createTRPCRouter({
    getConfig: protectedProcedure
      .output(WhatsAppConfigOutputSchema.nullable())
      .query(async ({ ctx }) => {
        if (!ctx.tenant) {
          throw new Error('Tenant not found in context');
        }

        const lang = ctx.user?.language === 'pt' ? 'pt' : 'en';
        return await whatsAppService.getConfig(ctx.tenant.id, lang);
      }),

    saveConfig: protectedProcedure
      .input(SaveWhatsAppConfigInputSchema)
      .output(WhatsAppConfigOutputSchema)
      .mutation(async ({ ctx, input }) => {
        if (!ctx.tenant) {
          throw new Error('Tenant not found in context');
        }

        const lang = ctx.user?.language === 'pt' ? 'pt' : 'en';
        const config = await whatsAppService.saveConfig(
          ctx.tenant.id,
          input.accessToken,
          input.phoneNumberId,
          input.businessAccountId,
          lang,
        );

        try {
          await whatsAppService.activateWebhook(ctx.tenant.id, lang);
        } catch (error) {
          logger.error('[WhatsAppRouter] Failed to auto-activate webhook after saveConfig', error instanceof Error ? error.stack : error);
        }

        return config;
      }),

    activateWebhook: protectedProcedure
      .output(WebhookOperationOutputSchema)
      .mutation(async ({ ctx }) => {
        if (!ctx.tenant) {
          throw new Error('Tenant not found in context');
        }

        const lang = ctx.user?.language === 'pt' ? 'pt' : 'en';
        return await whatsAppService.activateWebhook(ctx.tenant.id, lang);
      }),

    deactivateWebhook: protectedProcedure
      .output(WebhookOperationOutputSchema)
      .mutation(async ({ ctx }) => {
        if (!ctx.tenant) {
          throw new Error('Tenant not found in context');
        }

        const lang = ctx.user?.language === 'pt' ? 'pt' : 'en';
        return await whatsAppService.deactivateWebhook(ctx.tenant.id, lang);
      }),

    sendTestMessage: protectedProcedure
      .input(SendTestMessageInputSchema)
      .output(SendTestMessageOutputSchema)
      .mutation(async ({ ctx, input }) => {
        if (!ctx.tenant) {
          throw new Error('Tenant not found in context');
        }

        const lang = ctx.user?.language === 'pt' ? 'pt' : 'en';
        const result = await whatsAppConnector.sendMessage(
          {
            tenantId: ctx.tenant.id,
            to: input.to,
            text: input.text,
          },
          lang,
        );

        return {
          success: result.success,
          messageId: result.messageId,
          message: result.success
            ? lang === 'pt'
              ? 'Mensagem enviada com sucesso'
              : 'Message sent successfully'
            : result.error || (lang === 'pt' ? 'Falha ao enviar mensagem' : 'Failed to send message'),
        };
      }),

    activateWebhookFromCli: publicProcedure
      .input(ActivateWebhookCliInputSchema)
      .output(WebhookOperationOutputSchema)
      .mutation(async ({ input }) => {
        const { tenantId, secret } = input;
        const lang: 'pt' | 'en' = 'en';

        const config = await whatsAppService.getConfig(tenantId, lang);
        if (!config) {
          throw new Error('WhatsApp configuration not found for tenant');
        }

        if (secret !== config.accessToken) {
          throw new Error('Invalid secret for WhatsApp webhook activation for this tenant');
        }

        return await whatsAppService.activateWebhook(tenantId, lang);
      }),
  });
};
