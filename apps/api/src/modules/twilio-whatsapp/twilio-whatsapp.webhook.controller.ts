import {
  Controller,
  Post,
  Body,
  Param,
  HttpCode,
  HttpStatus,
  Logger,
  Headers,
  Req,
} from '@nestjs/common';
import { createHash } from 'node:crypto';
import { TwilioWhatsAppConnector } from './twilio-whatsapp.connector';
import { TwilioWhatsAppService } from './twilio-whatsapp.service';
import { MessageSyncService } from '../message-sync/message-sync.service';
import { PrismaService } from '../../prisma/prisma.service';
import { ConfigService } from '@nestjs/config';
import { isProviderCapabilityEnabled } from '../provider-activation/provider-activation.utils';

const errorMessages = {
  invalidTenant: {
    en: 'Invalid tenant ID or tenant not found',
    pt: 'ID do tenant inválido ou tenant não encontrado',
  },
  invalidPayload: {
    en: 'Invalid webhook payload received',
    pt: 'Payload de webhook inválido recebido',
  },
  configNotFound: {
    en: 'Twilio WhatsApp configuration not found for tenant',
    pt: 'Configuração do Twilio WhatsApp não encontrada para o tenant',
  },
  processingError: {
    en: 'Error processing Twilio WhatsApp webhook',
    pt: 'Erro ao processar webhook do Twilio WhatsApp',
  },
  signatureInvalid: {
    en: 'Invalid webhook signature',
    pt: 'Assinatura do webhook inválida',
  },
};

@Controller('webhooks/twilio/whatsapp')
export class TwilioWhatsAppWebhookController {
  private readonly logger = new Logger(TwilioWhatsAppWebhookController.name);

  constructor(
    private readonly twilioWhatsAppConnector: TwilioWhatsAppConnector,
    private readonly messageSyncService: MessageSyncService,
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
    private readonly twilioWhatsAppService: TwilioWhatsAppService,
  ) { }

  @Post('global')
  @HttpCode(HttpStatus.OK)
  async handleGlobalWebhook(
    @Body() body: any,
    @Headers() headers: Record<string, string>,
    @Req() req: any,
  ): Promise<{ ok: boolean }> {
    const lang: 'pt' | 'en' = 'en';

    try {
      this.logger.log('Received global Twilio WhatsApp webhook');

      if (!body || typeof body !== 'object') {
        this.logger.warn(errorMessages.invalidPayload[lang]);
        return { ok: true };
      }

      const toNumber = body.To;

      if (!toNumber) {
        this.logger.warn('Received webhook without "To" field');
        return { ok: true };
      }

      const tenantId = await this.twilioWhatsAppService.getTenantIdByFromNumber(toNumber);

      if (!tenantId) {
        this.logger.warn(`No tenant found for number: ${toNumber}`);
        return { ok: true };
      }

      this.logger.log(`Routing global webhook to tenant: ${tenantId}`);
      return this.processWebhook(tenantId, body, headers, req, lang);
    } catch (error) {
      this.logger.error(
        `Error processing global webhook`,
        error instanceof Error ? error.stack : error,
      );
      return { ok: true };
    }
  }

  @Post(':tenantId')
  @HttpCode(HttpStatus.OK)
  async handleWebhook(
    @Param('tenantId') tenantId: string,
    @Body() body: any,
    @Headers() headers: Record<string, string>,
    @Req() req: any,
  ): Promise<{ ok: boolean }> {
    const lang: 'pt' | 'en' = 'en';

    this.logger.log(`Received Twilio WhatsApp webhook for tenant: ${tenantId}`);

    const tenant = await this.validateTenant(tenantId);
    if (!tenant) {
      this.logger.warn(`${errorMessages.invalidTenant[lang]} - Tenant: ${tenantId}`);
      return { ok: true };
    }

    return this.processWebhook(tenantId, body, headers, req, lang);
  }

  private async processWebhook(
    tenantId: string,
    body: any,
    headers: Record<string, string>,
    req: any,
    lang: 'pt' | 'en',
  ): Promise<{ ok: boolean }> {
    this.logger.log(`Processing valid webhook for tenant: ${tenantId}`);

    const config = await (this.prisma as any).twilioWhatsAppConnection.findUnique({
      where: { tenantId },
    });

    if (!config) {
      this.logger.warn(`${errorMessages.configNotFound[lang]} - Tenant: ${tenantId}`);
      return { ok: true };
    }

    const isDeliveryStatusCallback = typeof body?.MessageSid === 'string' && typeof body?.MessageStatus === 'string';
    const shouldValidate = this.configService.get<string>('TWILIO_VALIDATE_SIGNATURE') === 'true' || isDeliveryStatusCallback;
    if (shouldValidate) {
      try {
        const signature = headers['x-twilio-signature'] || headers['X-Twilio-Signature'];
        const apiUrl = this.configService.get<string>('API_URL');
        const baseUrl = apiUrl || `${req.protocol}://${req.get('host')}`;

        // Determine which URL to validate against
        // If the request path contains 'global', use the global URL
        const isGlobal = req.path.includes('global');
        const url = isGlobal
          ? `${baseUrl}/webhooks/twilio/whatsapp/global`
          : `${baseUrl}/webhooks/twilio/whatsapp/${tenantId}`;

        this.twilioWhatsAppConnector.validateSignature({
          signature,
          authToken: config.authToken || this.configService.get<string>('TWILIO_AUTH_TOKEN') || '',
          url,
          body,
          lang,
        });
      } catch (e) {
        this.logger.warn(`${errorMessages.signatureInvalid[lang]} - Tenant: ${tenantId}`);
        return { ok: true };
      }
    }

    if (typeof body?.MessageSid === 'string' && typeof body?.MessageStatus === 'string') {
      const providerStatus = body.MessageStatus.toLowerCase();
      const deliveryStatus = ['sent', 'delivered', 'read'].includes(providerStatus)
        ? 'SENT'
        : ['failed', 'undelivered'].includes(providerStatus)
          ? 'FAILED'
          : ['queued', 'accepted', 'sending'].includes(providerStatus)
            ? 'SENDING'
            : 'UNKNOWN';
      const occurredAt = typeof body.EventDate === 'string' && Number.isFinite(Date.parse(body.EventDate))
        ? new Date(body.EventDate)
        : new Date();
      const eventKey = createHash('sha256').update(`TWILIO|${body.MessageSid}|${providerStatus}|${body.ErrorCode ?? ''}`).digest('hex');
      await this.messageSyncService.reconcileProviderDeliveryEvent({
        tenantId,
        provider: 'TWILIO_WHATSAPP',
        providerMessageId: body.MessageSid,
        deliveryStatus,
        providerStatus,
        eventKey,
        occurredAt,
      });
      return { ok: true };
    }

    if (!await isProviderCapabilityEnabled(this.prisma, tenantId, 'TWILIO_WHATSAPP', 'syncEnabled')) return { ok: true };

    const parsed = this.twilioWhatsAppConnector.parseIncoming(body);
    if (parsed.type === 'message' && parsed.from && parsed.text) {
      await this.messageSyncService.handleIncomingMessage({
        tenantId,
        channel: 'WHATSAPP',
        customerNumber: parsed.from,
        text: parsed.text,
        metadata: {
          channelProvider: 'TWILIO',
          messageSid: parsed.messageSid,
          raw: parsed.raw,
        },
      });
    }

    return { ok: true };
  }

  private async validateTenant(tenantId: string) {
    try {
      return await (this.prisma as any).tenant.findUnique({
        where: { id: tenantId },
      });
    } catch {
      return null;
    }
  }
}
