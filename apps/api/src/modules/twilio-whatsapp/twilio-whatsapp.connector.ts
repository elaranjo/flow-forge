import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { isProviderCapabilityEnabled, pauseProviderAfterCredentialRevocation, type ProviderDeliveryStatus } from '../provider-activation/provider-activation.utils';
import { TRPCError } from '@trpc/server';
import crypto from 'crypto';
import { ConfigService } from '@nestjs/config';

const errorMessages = {
  configNotFound: {
    en: 'Twilio WhatsApp configuration not found for tenant',
    pt: 'Configuração do Twilio WhatsApp não encontrada para o tenant',
  },
  sendMessageFailed: {
    en: 'Failed to send message via Twilio WhatsApp',
    pt: 'Falha ao enviar mensagem via Twilio WhatsApp',
  },
  invalidSignature: {
    en: 'Invalid Twilio webhook signature',
    pt: 'Assinatura inválida do webhook Twilio',
  },
};

export interface SendTwilioWhatsAppMessagePayload {
  tenantId: string;
  to: string;
  text: string;
}

export interface SendTwilioWhatsAppMessageResponse {
  success: boolean;
  deliveryStatus?: ProviderDeliveryStatus;
  messageSid?: string;
  error?: string;
}

export interface ParsedTwilioWebhook {
  type: 'message' | 'unknown';
  from?: string;
  to?: string;
  text?: string;
  messageSid?: string;
  raw: any;
}

@Injectable()
export class TwilioWhatsAppConnector {
  private readonly twilioApiBaseUrl = 'https://api.twilio.com/2010-04-01';
  private readonly logger = new Logger(TwilioWhatsAppConnector.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
  ) { }

  async sendMessage(
    payload: SendTwilioWhatsAppMessagePayload,
    lang: 'pt' | 'en' = 'en',
  ): Promise<SendTwilioWhatsAppMessageResponse> {
    let deliveryStatus: ProviderDeliveryStatus = 'FAILED';
    try {
      if (!await isProviderCapabilityEnabled(this.prisma, payload.tenantId, 'TWILIO_WHATSAPP', 'sendEnabled')) {
        throw new Error('Twilio WhatsApp sending is not accepted and enabled for this tenant and environment');
      }
      const config = await (this.prisma as any).twilioWhatsAppConnection.findUnique({
        where: { tenantId: payload.tenantId },
      });

      if (!config) {
        throw new TRPCError({
          code: 'NOT_FOUND',
          message: errorMessages.configNotFound[lang],
        });
      }

      const accountSid: string = config.accountSid || this.configService.get<string>('TWILIO_ACCOUNT_SID') || '';
      const authToken: string = config.authToken || this.configService.get<string>('TWILIO_AUTH_TOKEN') || '';
      const fromNumber: string = config.fromNumber;

      if (!accountSid || !authToken) {
        throw new Error('Missing Twilio Credentials');
      }

      const url = `${this.twilioApiBaseUrl}/Accounts/${accountSid}/Messages.json`;

      const toValue = payload.to.startsWith('whatsapp:')
        ? payload.to
        : `whatsapp:+${payload.to.replace(/\D/g, '')}`;

      const fromValue = fromNumber.startsWith('whatsapp:')
        ? fromNumber
        : `whatsapp:${fromNumber}`;

      const bodyParams = new URLSearchParams();
      bodyParams.set('From', fromValue);
      bodyParams.set('To', toValue);
      bodyParams.set('Body', payload.text);
      const apiUrl = (this.configService.get<string>('API_URL') ?? process.env.API_URL)?.replace(/\/$/, '');
      if (apiUrl) bodyParams.set('StatusCallback', `${apiUrl}/webhooks/twilio/whatsapp/${encodeURIComponent(payload.tenantId)}`);

      const basicAuth = Buffer.from(`${accountSid}:${authToken}`).toString('base64');

      deliveryStatus = 'UNKNOWN';
      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          Authorization: `Basic ${basicAuth}`,
        },
        body: bodyParams.toString(),
      });

      const data: any = await response.json().catch(() => ({}));

      this.logger.debug({ data }, 'Twilio API Response');

      if (!response.ok) {
        this.logger.error({ error: data }, 'Twilio API error');
        deliveryStatus = response.status >= 500 || response.status === 408 ? 'UNKNOWN' : 'FAILED';
        if (response.status === 401 || response.status === 403) {
          await pauseProviderAfterCredentialRevocation(this.prisma, payload.tenantId, 'TWILIO_WHATSAPP');
        }
        throw new Error(data?.message || 'Unknown error');
      }

      deliveryStatus = typeof data?.sid === 'string' && data.sid.length > 0 ? 'SENT' : 'UNKNOWN';

      return {
        success: true,
        deliveryStatus,
        messageSid: data?.sid,
      };
    } catch (error) {
      this.logger.error({ error }, 'Error sending Twilio WhatsApp message');

      if (error instanceof TRPCError) {
        throw error;
      }

      return {
        success: false,
        deliveryStatus,
        error: error instanceof Error ? error.message : errorMessages.sendMessageFailed[lang],
      };
    }
  }

  parseIncoming(body: any): ParsedTwilioWebhook {
    try {
      if (!body || typeof body !== 'object') {
        return { type: 'unknown', raw: body };
      }

      const from = typeof body.From === 'string' ? body.From : undefined;
      const to = typeof body.To === 'string' ? body.To : undefined;
      const text = typeof body.Body === 'string' ? body.Body : undefined;
      const messageSid = typeof body.MessageSid === 'string' ? body.MessageSid : undefined;

      if (!from || !text) {
        return { type: 'unknown', raw: body };
      }

      return {
        type: 'message',
        from,
        to,
        text,
        messageSid,
        raw: body,
      };
    } catch (error) {
      this.logger.error({ error }, 'Failed to parse incoming Twilio payload');
      return { type: 'unknown', raw: body };
    }
  }

  validateSignature(params: {
    signature: string | undefined;
    authToken: string;
    url: string;
    body: Record<string, any>;
    lang?: 'pt' | 'en';
  }): void {
    const lang = params.lang ?? 'en';

    if (!params.signature) {
      throw new TRPCError({
        code: 'UNAUTHORIZED',
        message: errorMessages.invalidSignature[lang],
      });
    }

    // Twilio signature algorithm:
    // base64encode(HMAC-SHA1(authToken, url + concat(sortedParamsKeyValue)))
    const sortedKeys = Object.keys(params.body || {}).sort();
    const data = `${params.url}${sortedKeys.map((k) => `${k}${params.body[k]}`).join('')}`;

    const expected = crypto.createHmac('sha1', params.authToken).update(data).digest('base64');

    if (expected !== params.signature) {
      throw new TRPCError({
        code: 'UNAUTHORIZED',
        message: errorMessages.invalidSignature[lang],
      });
    }
  }
}
