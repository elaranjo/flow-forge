import { Logger } from '@nestjs/common';
import { createTRPCRouter, protectedProcedure } from '../../trpc/trpc';
import { TwilioWhatsAppService } from './twilio-whatsapp.service';
import { TwilioWhatsAppConnector } from './twilio-whatsapp.connector';
import {
  TwilioWhatsAppConfigOutputSchema,
  SaveTwilioWhatsAppConfigInputSchema,
  WebhookOperationOutputSchema,
  SendTestMessageInputSchema,
  SendTestMessageOutputSchema,
} from './twilio-whatsapp-router.types';

const logger = new Logger('TwilioWhatsAppRouter');

export const createTwilioWhatsAppRouter = (
  twilioWhatsAppService: TwilioWhatsAppService,
  twilioWhatsAppConnector: TwilioWhatsAppConnector,
) => {
  return createTRPCRouter({
    getConfig: protectedProcedure
      .output(TwilioWhatsAppConfigOutputSchema.nullable())
      .query(async ({ ctx }) => {
        if (!ctx.tenant) {
          throw new Error('Tenant not found in context');
        }

        const lang = ctx.user?.language === 'pt' ? 'pt' : 'en';
        return await twilioWhatsAppService.getConfig(ctx.tenant.id, lang);
      }),

    saveConfig: protectedProcedure
      .input(SaveTwilioWhatsAppConfigInputSchema)
      .output(TwilioWhatsAppConfigOutputSchema)
      .mutation(async ({ ctx, input }) => {
        if (!ctx.tenant) {
          throw new Error('Tenant not found in context');
        }

        const lang = ctx.user?.language === 'pt' ? 'pt' : 'en';
        const config = await twilioWhatsAppService.saveConfig(
          ctx.tenant.id,
          input.accountSid,
          input.authToken,
          input.fromNumber,
          lang,
        );

        try {
          await twilioWhatsAppService.activateWebhook(ctx.tenant.id, lang);
        } catch (error) {
          logger.error('[TwilioWhatsAppRouter] Failed to auto-activate webhook after saveConfig', error instanceof Error ? error.stack : error);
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
        return await twilioWhatsAppService.activateWebhook(ctx.tenant.id, lang);
      }),

    deactivateWebhook: protectedProcedure
      .output(WebhookOperationOutputSchema)
      .mutation(async ({ ctx }) => {
        if (!ctx.tenant) {
          throw new Error('Tenant not found in context');
        }

        const lang = ctx.user?.language === 'pt' ? 'pt' : 'en';
        return await twilioWhatsAppService.deactivateWebhook(ctx.tenant.id, lang);
      }),

    sendTestMessage: protectedProcedure
      .input(SendTestMessageInputSchema)
      .output(SendTestMessageOutputSchema)
      .mutation(async ({ ctx, input }) => {
        if (!ctx.tenant) {
          throw new Error('Tenant not found in context');
        }

        const lang = ctx.user?.language === 'pt' ? 'pt' : 'en';
        const result = await twilioWhatsAppConnector.sendMessage(
          {
            tenantId: ctx.tenant.id,
            to: input.to,
            text: input.text,
          },
          lang,
        );

        return {
          success: result.success,
          messageSid: result.messageSid,
          message: result.success
            ? lang === 'pt'
              ? 'Mensagem enviada com sucesso'
              : 'Message sent successfully'
            : result.error || (lang === 'pt' ? 'Falha ao enviar mensagem' : 'Failed to send message'),
        };
      }),
  });
};
