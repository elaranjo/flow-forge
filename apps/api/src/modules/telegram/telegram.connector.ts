import { Injectable, Logger } from '@nestjs/common';
import * as crypto from 'crypto';
import { PrismaService } from '../../prisma/prisma.service';
import { TRPCError } from '@trpc/server';

/**
 * Mensagens de erro traduzidas
 */
const errorMessages = {
  configNotFound: {
    en: 'Telegram configuration not found for tenant',
    pt: 'Configuração do Telegram não encontrada para o tenant',
  },
  botTokenMissing: {
    en: 'Bot token not configured',
    pt: 'Token do bot não configurado',
  },
  sendMessageFailed: {
    en: 'Failed to send message via Telegram',
    pt: 'Falha ao enviar mensagem via Telegram',
  },
  invalidUpdate: {
    en: 'Invalid Telegram update format',
    pt: 'Formato de atualização do Telegram inválido',
  },
  apiError: {
    en: 'Telegram API error',
    pt: 'Erro na API do Telegram',
  },
};

/**
 * Interface para payload de envio de mensagem
 */
export interface SendMessagePayload {
  tenantId: string;
  chatId: string | number;
  text: string;
  parseMode?: 'Markdown' | 'HTML' | 'MarkdownV2';
  replyToMessageId?: number;
}

/**
 * Interface para mensagem extraída do Telegram
 */
export interface ExtractedMessage {
  messageId: number;
  chatId: number;
  senderId: number;
  senderUsername?: string;
  senderFirstName?: string;
  senderLastName?: string;
  text?: string;
  timestamp: Date;
  type: 'text' | 'photo' | 'video' | 'document' | 'audio' | 'voice' | 'sticker' | 'location' | 'contact' | 'unknown';
  metadata?: Record<string, any>;
}

/**
 * Interface para update parseado do Telegram
 */
export interface ParsedUpdate {
  updateId: number;
  type: 'message' | 'edited_message' | 'callback_query' | 'inline_query' | 'unknown';
  message?: ExtractedMessage;
  callbackQuery?: {
    id: string;
    data?: string;
    message?: ExtractedMessage;
  };
  raw: any;
}

/**
 * Interface para resposta de envio de mensagem
 */
export interface SendMessageResponse {
  success: boolean;
  messageId?: number;
  error?: string;
}

/**
 * Connector para integração com Telegram Bot API
 * Responsável por enviar e receber mensagens via Telegram
 */
@Injectable()
export class TelegramConnector {
  private readonly logger = new Logger(TelegramConnector.name);
  private readonly telegramApiUrl = process.env.TELEGRAM_API_BASE_URL || 'http://localhost:4010';

  constructor(private readonly prisma: PrismaService) {}

  /**
   * Envia uma mensagem via Telegram
   * @param payload Dados da mensagem a enviar
   * @param lang Idioma para mensagens de erro
   * @returns Resposta com sucesso e ID da mensagem
   */
  async sendMessage(
    payload: SendMessagePayload,
    lang: 'pt' | 'en' = 'en',
  ): Promise<SendMessageResponse> {
    try {
      // Buscar configuração do bot para o tenant
      const config = await this.prisma.telegramConnection.findFirst({
        where: { tenantId: payload.tenantId },
      });

      if (!config) {
        throw new TRPCError({
          code: 'NOT_FOUND',
          message: errorMessages.configNotFound[lang],
        });
      }

      if (!config.botToken) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: errorMessages.botTokenMissing[lang],
        });
      }

      // Preparar payload para API do Telegram
      const telegramPayload: any = {
        chat_id: payload.chatId,
        text: payload.text,
      };

      if (payload.parseMode) {
        telegramPayload.parse_mode = payload.parseMode;
      }

      if (payload.replyToMessageId) {
        telegramPayload.reply_to_message_id = payload.replyToMessageId;
      }

      // Enviar mensagem via API do Telegram
      const url = `${this.telegramApiUrl}/bot${config.botToken}/sendMessage`;
      
      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(telegramPayload),
      });

      const data = await response.json();

      if (!response.ok || !data.ok) {
        this.logger.error({ data }, '[TelegramConnector] API error');
        throw new Error(data.description || 'Unknown error');
      }

      return {
        success: true,
        messageId: data.result?.message_id,
      };
    } catch (error) {
      this.logger.error('[TelegramConnector] Error sending message', error instanceof Error ? error.stack : error);

      if (error instanceof TRPCError) {
        throw error;
      }

      return {
        success: false,
        error: error instanceof Error ? error.message : errorMessages.sendMessageFailed[lang],
      };
    }
  }

  /**
   * Parseia um update recebido do Telegram
   * @param update Update raw do Telegram
   * @returns Update parseado e estruturado
   */
  parseIncoming(update: any): ParsedUpdate {
    try {
      if (!update || typeof update !== 'object') {
        throw new Error('Invalid update format');
      }

      const parsed: ParsedUpdate = {
        updateId: update.update_id,
        type: 'unknown',
        raw: update,
      };

      // Determinar tipo de update
      if (update.message) {
        parsed.type = 'message';
        parsed.message = this.extractMessage(update.message);
      } else if (update.edited_message) {
        parsed.type = 'edited_message';
        parsed.message = this.extractMessage(update.edited_message);
      } else if (update.callback_query) {
        parsed.type = 'callback_query';
        parsed.callbackQuery = {
          id: update.callback_query.id,
          data: update.callback_query.data,
          message: update.callback_query.message
            ? this.extractMessage(update.callback_query.message)
            : undefined,
        };
      } else if (update.inline_query) {
        parsed.type = 'inline_query';
      }

      return parsed;
    } catch (error) {
      this.logger.error('[TelegramConnector] Error parsing update', error instanceof Error ? error.stack : error);
      
      // Retornar update básico em caso de erro
      return {
        updateId: update?.update_id || 0,
        type: 'unknown',
        raw: update,
      };
    }
  }

  /**
   * Extrai informações estruturadas de uma mensagem do Telegram
   * @param message Objeto de mensagem do Telegram
   * @returns Mensagem extraída e estruturada
   */
  extractMessage(message: any): ExtractedMessage {
    if (!message) {
      throw new Error('Message object is required');
    }

    const extracted: ExtractedMessage = {
      messageId: message.message_id,
      chatId: message.chat?.id,
      senderId: message.from?.id,
      senderUsername: message.from?.username,
      senderFirstName: message.from?.first_name,
      senderLastName: message.from?.last_name,
      text: message.text,
      timestamp: message.date ? new Date(message.date * 1000) : new Date(),
      type: 'unknown',
      metadata: {},
    };

    // Determinar tipo de mensagem
    if (message.text) {
      extracted.type = 'text';
    } else if (message.photo) {
      extracted.type = 'photo';
      extracted.metadata!.photo = message.photo;
      extracted.text = message.caption || '[Photo]';
    } else if (message.video) {
      extracted.type = 'video';
      extracted.metadata!.video = message.video;
      extracted.text = message.caption || '[Video]';
    } else if (message.document) {
      extracted.type = 'document';
      extracted.metadata!.document = message.document;
      extracted.text = message.caption || '[Document]';
    } else if (message.audio) {
      extracted.type = 'audio';
      extracted.metadata!.audio = message.audio;
      extracted.text = '[Audio]';
    } else if (message.voice) {
      extracted.type = 'voice';
      extracted.metadata!.voice = message.voice;
      extracted.text = '[Voice message]';
    } else if (message.sticker) {
      extracted.type = 'sticker';
      extracted.metadata!.sticker = message.sticker;
      extracted.text = message.sticker.emoji || '[Sticker]';
    } else if (message.location) {
      extracted.type = 'location';
      extracted.metadata!.location = message.location;
      extracted.text = `[Location: ${message.location.latitude}, ${message.location.longitude}]`;
    } else if (message.contact) {
      extracted.type = 'contact';
      extracted.metadata!.contact = message.contact;
      extracted.text = `[Contact: ${message.contact.first_name}]`;
    }

    // Adicionar informações extras ao metadata
    if (message.reply_to_message) {
      extracted.metadata!.replyTo = {
        messageId: message.reply_to_message.message_id,
        text: message.reply_to_message.text,
      };
    }

    if (message.forward_from) {
      extracted.metadata!.forwardedFrom = {
        userId: message.forward_from.id,
        username: message.forward_from.username,
        firstName: message.forward_from.first_name,
      };
    }

    if (message.entities) {
      extracted.metadata!.entities = message.entities;
    }

    return extracted;
  }

  /**
   * Valida o secret token de um webhook do Telegram
   *
   * O Telegram envia o token configurado via `setWebhook(secret_token=...)` no
   * header `X-Telegram-Bot-Api-Secret-Token` de cada requisição de webhook.
   * A validação recomendada é uma comparação em tempo constante entre o token
   * configurado e o token recebido (NÃO é um HMAC do body — ver task 4.3).
   *
   * @param secretToken Token secreto configurado ao chamar setWebhook
   * @param receivedToken Token recebido no header X-Telegram-Bot-Api-Secret-Token
   * @returns True se os tokens coincidem em tempo constante
   */
  validateSignature(
    secretToken: string | undefined,
    receivedToken: string | undefined,
  ): boolean {
    // Sem token configurado, não é possível validar → rejeita por segurança
    if (!secretToken) {
      this.logger.warn(
        '[TelegramConnector] No secret token configured - rejecting webhook request',
      );
      return false;
    }

    // Header ausente → rejeita
    if (!receivedToken) {
      this.logger.warn(
        '[TelegramConnector] Missing X-Telegram-Bot-Api-Secret-Token header - rejecting webhook request',
      );
      return false;
    }

    // timingSafeEqual lança se os buffers tiverem tamanhos diferentes,
    // então validamos o tamanho primeiro para evitar exceção e timing leak.
    const secretBuffer = Buffer.from(secretToken);
    const receivedBuffer = Buffer.from(receivedToken);

    if (secretBuffer.length !== receivedBuffer.length) {
      this.logger.warn(
        '[TelegramConnector] Secret token length mismatch - rejecting webhook request',
      );
      return false;
    }

    return crypto.timingSafeEqual(secretBuffer, receivedBuffer);
  }

  /**
   * Busca informações do bot via API do Telegram
   * Útil para validar token e obter informações do bot
   * 
   * @param tenantId ID do tenant
   * @param lang Idioma para mensagens de erro
   * @returns Informações do bot
   */
  async getBotInfo(tenantId: string, lang: 'pt' | 'en' = 'en') {
    try {
      const config = await this.prisma.telegramConnection.findFirst({
        where: { tenantId },
      });

      if (!config) {
        throw new TRPCError({
          code: 'NOT_FOUND',
          message: errorMessages.configNotFound[lang],
        });
      }

      const url = `${this.telegramApiUrl}/bot${config.botToken}/getMe`;
      const response = await fetch(url);
      const data = await response.json();

      if (!response.ok || !data.ok) {
        throw new Error(data.description || errorMessages.apiError[lang]);
      }

      return {
        id: data.result.id,
        username: data.result.username,
        firstName: data.result.first_name,
        canJoinGroups: data.result.can_join_groups,
        canReadAllGroupMessages: data.result.can_read_all_group_messages,
        supportsInlineQueries: data.result.supports_inline_queries,
      };
    } catch (error) {
      this.logger.error('[TelegramConnector] Error getting bot info', error instanceof Error ? error.stack : error);
      throw error;
    }
  }

  /**
   * Envia ação de digitação (typing indicator)
   * Mostra ao usuário que o bot está processando
   * 
   * @param tenantId ID do tenant
   * @param chatId ID do chat
   * @param action Tipo de ação (typing, upload_photo, etc)
   */
  async sendChatAction(
    tenantId: string,
    chatId: string | number,
    action: 'typing' | 'upload_photo' | 'upload_video' | 'upload_document' = 'typing',
  ): Promise<boolean> {
    try {
      const config = await this.prisma.telegramConnection.findFirst({
        where: { tenantId },
      });

      if (!config) {
        return false;
      }

      const url = `${this.telegramApiUrl}/bot${config.botToken}/sendChatAction`;
      
      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          chat_id: chatId,
          action,
        }),
      });

      const data = await response.json();
      return data.ok === true;
    } catch (error) {
      this.logger.error('[TelegramConnector] Error sending chat action', error instanceof Error ? error.stack : error);
      return false;
    }
  }
}
