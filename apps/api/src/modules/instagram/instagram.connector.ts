import { Injectable, Logger } from '@nestjs/common';
import * as crypto from 'crypto';
import { PrismaService } from '../../prisma/prisma.service';

export interface SendInstagramMessagePayload {
  tenantId: string;
  recipientId: string;
  text: string;
  mediaUrl?: string;
  mediaType?: 'image' | 'video' | 'audio';
}

export interface SendInstagramMessageResponse {
  success: boolean;
  messageId?: string;
  error?: string;
}

export interface ParsedInstagramMessage {
  senderId: string;
  recipientId: string;
  messageId: string;
  text?: string;
  attachments?: Array<{ type: string; url?: string }>;
  timestamp: Date;
  raw: any;
}

export interface ParsedInstagramWebhook {
  type: 'message' | 'echo' | 'standby' | 'unknown';
  businessAccountId?: string;
  messages: ParsedInstagramMessage[];
  raw: any;
}

@Injectable()
export class InstagramConnector {
  private readonly logger = new Logger(InstagramConnector.name);
  private readonly graphApiBaseUrl = 'https://graph.facebook.com/v18.0';

  constructor(private readonly prisma: PrismaService) {}

  /**
   * Validate incoming Meta/Instagram Webhook signature using HMAC-SHA256
   */
  validateSignature(
    rawBody: string | Buffer,
    signatureHeader?: string,
    appSecret?: string,
  ): boolean {
    const secret = appSecret || process.env.META_APP_SECRET || process.env.INSTAGRAM_APP_SECRET;
    if (!secret) {
      this.logger.warn('[InstagramConnector] No META_APP_SECRET configured for signature verification');
      return true; // Allow in dev/mock environment if no secret configured
    }

    if (!signatureHeader) {
      this.logger.warn('[InstagramConnector] Missing X-Hub-Signature-256 header');
      return false;
    }

    try {
      const parts = signatureHeader.split('=');
      const signature = parts.length === 2 ? parts[1] : parts[0];

      const expectedSignature = crypto
        .createHmac('sha256', secret)
        .update(rawBody)
        .digest('hex');

      const sigBuffer = Buffer.from(signature, 'hex');
      const expectedBuffer = Buffer.from(expectedSignature, 'hex');

      if (sigBuffer.length !== expectedBuffer.length) {
        return false;
      }

      return crypto.timingSafeEqual(sigBuffer, expectedBuffer);
    } catch (error) {
      this.logger.error('[InstagramConnector] Error verifying signature', error);
      return false;
    }
  }

  /**
   * Verify Webhook challenge for Meta GET verification handshake
   */
  verifyWebhookChallenge(
    mode: string,
    token: string,
    challenge: string,
    expectedVerifyToken?: string,
  ): string | null {
    const verifyToken =
      expectedVerifyToken ||
      process.env.META_WEBHOOK_VERIFY_TOKEN ||
      process.env.INSTAGRAM_VERIFY_TOKEN ||
      'flowforge_meta_verify';

    if (mode === 'subscribe' && token === verifyToken) {
      return challenge;
    }

    return null;
  }

  /**
   * Send text or media direct message via Meta Graph API v18+
   */
  async sendMessage(payload: SendInstagramMessagePayload): Promise<SendInstagramMessageResponse> {
    try {
      const connection = await this.prisma.instagramConnection.findFirst({
        where: {
          tenantId: payload.tenantId,
          active: true,
        },
      });

      if (!connection) {
        this.logger.warn(`[InstagramConnector] No active Instagram connection found for tenant ${payload.tenantId}`);
        return {
          success: false,
          error: `Instagram connection not found or inactive for tenant ${payload.tenantId}`,
        };
      }

      const recipientId = payload.recipientId;
      let messagePayload: any = {};

      if (payload.mediaUrl) {
        messagePayload = {
          attachment: {
            type: payload.mediaType || 'image',
            payload: {
              url: payload.mediaUrl,
              is_reusable: true,
            },
          },
        };
      } else {
        messagePayload = {
          text: payload.text,
        };
      }

      const url = `${this.graphApiBaseUrl}/me/messages`;
      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${connection.pageAccessToken}`,
        },
        body: JSON.stringify({
          recipient: { id: recipientId },
          message: messagePayload,
          messaging_type: 'RESPONSE',
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        const errorMsg = data?.error?.message || `HTTP ${response.status} ${response.statusText}`;
        this.logger.error(`[InstagramConnector] Meta Graph API error: ${errorMsg}`, data);
        return {
          success: false,
          error: errorMsg,
        };
      }

      return {
        success: true,
        messageId: data.message_id || data.recipient_id,
      };
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      this.logger.error(`[InstagramConnector] Failed to send message: ${errorMessage}`, error);
      return {
        success: false,
        error: errorMessage,
      };
    }
  }

  /**
   * Parse incoming webhook payload from Meta / Instagram messaging
   */
  parseWebhook(payload: any): ParsedInstagramWebhook {
    if (!payload || payload.object !== 'instagram' && payload.object !== 'page') {
      return { type: 'unknown', messages: [], raw: payload };
    }

    const messages: ParsedInstagramMessage[] = [];
    let businessAccountId: string | undefined;

    if (Array.isArray(payload.entry)) {
      for (const entry of payload.entry) {
        if (entry.id) {
          businessAccountId = entry.id;
        }

        const messagingEvents = entry.messaging || entry.standby || [];
        for (const event of messagingEvents) {
          if (event.message) {
            // Ignore echo messages (messages sent by our own page)
            if (event.message.is_echo) {
              continue;
            }

            const attachments = Array.isArray(event.message.attachments)
              ? event.message.attachments.map((att: any) => ({
                  type: att.type,
                  url: att.payload?.url,
                }))
              : undefined;

            messages.push({
              senderId: event.sender?.id,
              recipientId: event.recipient?.id,
              messageId: event.message.mid || `ig_${Date.now()}`,
              text: event.message.text,
              attachments,
              timestamp: event.timestamp ? new Date(event.timestamp) : new Date(),
              raw: event,
            });
          }
        }
      }
    }

    return {
      type: messages.length > 0 ? 'message' : 'unknown',
      businessAccountId,
      messages,
      raw: payload,
    };
  }
}
