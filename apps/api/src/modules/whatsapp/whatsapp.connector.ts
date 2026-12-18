import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { isProviderCapabilityEnabled, pauseProviderAfterCredentialRevocation, type ProviderDeliveryStatus } from '../provider-activation/provider-activation.utils';
import { TRPCError } from '@trpc/server';

const errorMessages = {
  configNotFound: {
    en: 'WhatsApp configuration not found for tenant',
    pt: 'Configuração do WhatsApp não encontrada para o tenant',
  },
  accessTokenMissing: {
    en: 'WhatsApp access token not configured',
    pt: 'Token de acesso do WhatsApp não configurado',
  },
  phoneNumberIdMissing: {
    en: 'WhatsApp phone number ID not configured',
    pt: 'Phone Number ID do WhatsApp não configurado',
  },
  sendMessageFailed: {
    en: 'Failed to send message via WhatsApp',
    pt: 'Falha ao enviar mensagem via WhatsApp',
  },
};

export interface SendWhatsAppMessagePayload {
  tenantId: string;
  to: string;
  text: string;
}

export interface SendWhatsAppMessageResponse {
  success: boolean;
  deliveryStatus?: ProviderDeliveryStatus;
  messageId?: string;
  error?: string;
}

export interface ParsedWhatsAppWebhook {
  type: 'message' | 'unknown';
  messages: Array<{
    from: string;
    messageId: string;
    timestamp?: Date;
    text?: string;
    raw: any;
  }>;
  raw: any;
}

export interface ParsedWhatsAppDeliveryStatus {
  messageId: string;
  status: string;
  timestamp: Date;
  raw: unknown;
}

@Injectable()
export class WhatsAppConnector {
  private readonly logger = new Logger(WhatsAppConnector.name);
  private readonly graphApiBaseUrl = 'https://graph.facebook.com/v18.0';

  constructor(private readonly prisma: PrismaService) {}

  async sendMessage(
    payload: SendWhatsAppMessagePayload,
    lang: 'pt' | 'en' = 'en',
  ): Promise<SendWhatsAppMessageResponse> {
    let deliveryStatus: ProviderDeliveryStatus = 'FAILED';
    try {
      if (!await isProviderCapabilityEnabled(this.prisma, payload.tenantId, 'META_WHATSAPP', 'sendEnabled')) {
        throw new Error('Meta WhatsApp sending is not accepted and enabled for this tenant and environment');
      }
      const config = await (this.prisma as any).whatsAppConnection.findUnique({
        where: { tenantId: payload.tenantId },
      });

      if (!config) {
        throw new TRPCError({
          code: 'NOT_FOUND',
          message: errorMessages.configNotFound[lang],
        });
      }

      if (!config.accessToken) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: errorMessages.accessTokenMissing[lang],
        });
      }

      if (!config.phoneNumberId) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: errorMessages.phoneNumberIdMissing[lang],
        });
      }

      const url = `${this.graphApiBaseUrl}/${config.phoneNumberId}/messages`;
      deliveryStatus = 'UNKNOWN';
      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${config.accessToken}`,
        },
        body: JSON.stringify({
          messaging_product: 'whatsapp',
          to: payload.to,
          type: 'text',
          text: {
            body: payload.text,
          },
        }),
      });
      const data: any = await response.json().catch(() => ({}));

      if (!response.ok) {
        this.logger.error({ data }, '[WhatsAppConnector] Graph API error');
        deliveryStatus = response.status >= 500 || response.status === 408 ? 'UNKNOWN' : 'FAILED';
        if (response.status === 401 || response.status === 403) {
          await pauseProviderAfterCredentialRevocation(this.prisma, payload.tenantId, 'META_WHATSAPP');
        }
        throw new Error(data?.error?.message || 'Unknown error');
      }

      const messageId = data?.messages?.[0]?.id;
      deliveryStatus = typeof messageId === 'string' && messageId.length > 0 ? 'SENT' : 'UNKNOWN';

      return {
        success: true,
        deliveryStatus,
        messageId,
      };
    } catch (error) {
      this.logger.error('[WhatsAppConnector] Error sending message', error instanceof Error ? error.stack : error);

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

  parseIncoming(payload: any): ParsedWhatsAppWebhook {
    try {
      const messages: ParsedWhatsAppWebhook['messages'] = [];

      const entries = Array.isArray(payload?.entry) ? payload.entry : [];

      for (const entry of entries) {
        const changes = Array.isArray(entry?.changes) ? entry.changes : [];

        for (const change of changes) {
          const value = change?.value;
          const incomingMessages = Array.isArray(value?.messages) ? value.messages : [];

          for (const msg of incomingMessages) {
            if (msg?.type === 'text') {
              messages.push({
                from: msg.from,
                messageId: msg.id,
                timestamp: msg.timestamp ? new Date(Number(msg.timestamp) * 1000) : undefined,
                text: msg?.text?.body,
                raw: msg,
              });
            } else {
              messages.push({
                from: msg.from,
                messageId: msg.id,
                timestamp: msg.timestamp ? new Date(Number(msg.timestamp) * 1000) : undefined,
                text: undefined,
                raw: msg,
              });
            }
          }
        }
      }

      return {
        type: messages.length > 0 ? 'message' : 'unknown',
        messages,
        raw: payload,
      };
    } catch (error) {
      this.logger.error('[WhatsAppConnector] Failed to parse incoming payload', error instanceof Error ? error.stack : error);
      return {
        type: 'unknown',
        messages: [],
        raw: payload,
      };
    }
  }

  parseDeliveryStatuses(payload: any): ParsedWhatsAppDeliveryStatus[] {
    const statuses: ParsedWhatsAppDeliveryStatus[] = [];
    const entries = Array.isArray(payload?.entry) ? payload.entry : [];
    for (const entry of entries) {
      const changes = Array.isArray(entry?.changes) ? entry.changes : [];
      for (const change of changes) {
        const items = Array.isArray(change?.value?.statuses) ? change.value.statuses : [];
        for (const item of items) {
          if (typeof item?.id !== 'string' || typeof item?.status !== 'string') continue;
          const seconds = Number(item.timestamp);
          statuses.push({
            messageId: item.id,
            status: item.status.toLowerCase(),
            timestamp: Number.isFinite(seconds) ? new Date(seconds * 1000) : new Date(),
            raw: item,
          });
        }
      }
    }
    return statuses;
  }
}
