import {
  Controller,
  Post,
  Get,
  Body,
  Param,
  HttpCode,
  HttpStatus,
  Logger,
  Query,
  Headers,
  Req,
} from '@nestjs/common';
import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { WhatsAppConnector } from './whatsapp.connector';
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
    en: 'WhatsApp configuration not found for tenant',
    pt: 'Configuração do WhatsApp não encontrada para o tenant',
  },
  processingError: {
    en: 'Error processing WhatsApp webhook',
    pt: 'Erro ao processar webhook do WhatsApp',
  },
};

@Controller('webhooks/whatsapp')
export class WhatsAppWebhookController {
  private readonly logger = new Logger(WhatsAppWebhookController.name);

  constructor(
    private readonly whatsAppConnector: WhatsAppConnector,
    private readonly messageSyncService: MessageSyncService,
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
  ) {}

  @Get(':tenantId')
  @HttpCode(HttpStatus.OK)
  async verifyWebhook(
    @Param('tenantId') tenantId: string,
    @Query('hub.mode') mode?: string,
    @Query('hub.verify_token') verifyToken?: string,
    @Query('hub.challenge') challenge?: string,
  ): Promise<string> {
    const expectedVerifyToken = this.configService.get<string>('WHATSAPP_VERIFY_TOKEN');

    if (mode === 'subscribe' && verifyToken && expectedVerifyToken && verifyToken === expectedVerifyToken) {
      this.logger.log(`[WhatsAppWebhookController] Webhook verified for tenant ${tenantId}`);
      return challenge || '';
    }

    this.logger.warn(`[WhatsAppWebhookController] Webhook verification failed for tenant ${tenantId}`);
    return '';
  }

  @Post(':tenantId')
  @HttpCode(HttpStatus.OK)
  async handleWebhook(
    @Param('tenantId') tenantId: string,
    @Body() body: any,
    @Headers('x-hub-signature-256') signature?: string,
    @Req() req?: any,
  ): Promise<{ ok: boolean }> {
    const lang: 'pt' | 'en' = 'en';

    try {
      this.logger.log(`Received WhatsApp webhook for tenant: ${tenantId}`);

      const tenant = await this.validateTenant(tenantId);
      if (!tenant) {
        this.logger.warn(`${errorMessages.invalidTenant[lang]} - Tenant: ${tenantId}`);
        return { ok: true };
      }

      if (!body || typeof body !== 'object') {
        this.logger.warn(`${errorMessages.invalidPayload[lang]} - Tenant: ${tenantId}`);
        return { ok: true };
      }

      const config = await (this.prisma as any).whatsAppConnection.findUnique({
        where: { tenantId },
      });

      if (!config) {
        this.logger.warn(`${errorMessages.configNotFound[lang]} - Tenant: ${tenantId}`);
        return { ok: true };
      }

      const deliveryStatuses = this.whatsAppConnector.parseDeliveryStatuses(body);
      if (deliveryStatuses.length > 0 && !this.hasValidMetaSignature(signature, req?.rawBody)) return { ok: true };
      for (const status of deliveryStatuses) {
        const deliveryStatus = status.status === 'failed'
          ? 'FAILED'
          : ['sent', 'delivered', 'read'].includes(status.status)
            ? 'SENT'
            : 'UNKNOWN';
        const eventKey = createHash('sha256').update(`META|${status.messageId}|${status.status}|${status.timestamp.toISOString()}`).digest('hex');
        await this.messageSyncService.reconcileProviderDeliveryEvent({
          tenantId,
          provider: 'META_WHATSAPP',
          providerMessageId: status.messageId,
          deliveryStatus,
          providerStatus: status.status,
          eventKey,
          occurredAt: status.timestamp,
        });
      }

      if (!await isProviderCapabilityEnabled(this.prisma, tenantId, 'META_WHATSAPP', 'syncEnabled')) return { ok: true };

      const parsed = this.whatsAppConnector.parseIncoming(body);

      if (parsed.type === 'message') {
        for (const msg of parsed.messages) {
          const customerNumber = msg.from;
          const text = msg.text || '';

          await this.messageSyncService.handleIncomingMessage({
            tenantId,
            channel: 'WHATSAPP',
            customerNumber,
            text,
            metadata: {
              channelProvider: 'META',
              messageId: msg.messageId,
              timestamp: msg.timestamp,
              raw: msg.raw,
            },
          });
        }
      }

      return { ok: true };
    } catch (error) {
      this.logger.error(
        `${errorMessages.processingError[lang]} - Tenant: ${tenantId}`,
        error instanceof Error ? error.stack : error,
      );
      return { ok: true };
    }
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

  private hasValidMetaSignature(signature: string | undefined, rawBody: Buffer | undefined): boolean {
    const secret = this.configService.get<string>('META_APP_SECRET');
    if (!secret || !signature || !rawBody) return false;
    const supplied = signature.startsWith('sha256=') ? signature.slice('sha256='.length) : '';
    const expected = createHmac('sha256', secret).update(rawBody).digest();
    const candidate = Buffer.from(supplied, 'hex');
    return candidate.length === expected.length && timingSafeEqual(candidate, expected);
  }
}
