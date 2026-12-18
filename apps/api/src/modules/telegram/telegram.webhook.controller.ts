import {
  Controller,
  Post,
  Body,
  Param,
  HttpCode,
  HttpStatus,
  Logger,
  Headers,
  UnauthorizedException,
} from '@nestjs/common';
import { TelegramConnector } from './telegram.connector';
import { MessageSyncService } from '../message-sync/message-sync.service';
import { PrismaService } from '../../prisma/prisma.service';

/**
 * Mensagens de erro traduzidas para logs
 */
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
    en: 'Telegram configuration not found for tenant',
    pt: 'Configuração do Telegram não encontrada para o tenant',
  },
  processingError: {
    en: 'Error processing Telegram webhook',
    pt: 'Erro ao processar webhook do Telegram',
  },
  noMessage: {
    en: 'No message found in update',
    pt: 'Nenhuma mensagem encontrada na atualização',
  },
};

/**
 * Controller para receber webhooks do Telegram
 * Endpoint público (não usa TRPC) para receber atualizações do Telegram Bot API
 */
@Controller('webhooks/telegram')
export class TelegramWebhookController {
  private readonly logger = new Logger(TelegramWebhookController.name);

  constructor(
    private readonly telegramConnector: TelegramConnector,
    private readonly messageSyncService: MessageSyncService,
    private readonly prisma: PrismaService,
  ) {}

  /**
   * NEW: Recebe webhooks do Telegram vinculados a um agente específico
   * Endpoint: /webhooks/telegram/:tenantId/:agentId
   * 
   * @param tenantId ID do tenant
   * @param agentId ID do agente
   * @param body Update do Telegram
   * @param headers Headers da requisição
   * @returns Sempre retorna 200 OK
   */
  @Post(':tenantId/:agentId')
  @HttpCode(HttpStatus.OK)
  async handleAgentWebhook(
    @Param('tenantId') tenantId: string,
    @Param('agentId') agentId: string,
    @Body() body: any,
    @Headers() headers: Record<string, string>,
  ): Promise<{ ok: boolean }> {
    const lang = await this.detectLanguage(tenantId);

    try {
      this.logger.log(
        `Received Telegram webhook for agent: ${agentId}, tenant: ${tenantId}, update_id: ${body?.update_id}`,
      );

      // Validar tenant existe
      const tenant = await this.validateTenant(tenantId);
      if (!tenant) {
        this.logger.warn(`Invalid tenant: ${tenantId}`);
        return { ok: true };
      }

      // Validar payload
      if (!body || typeof body !== 'object') {
        this.logger.warn(`Invalid payload for agent: ${agentId}`);
        return { ok: true };
      }

      // Validar configuração do Telegram existe para este agente
      const config = await (this.prisma as any).telegramConnection.findFirst({
        where: { agentId, tenantId },
      });

      if (!config) {
        this.logger.warn(`Telegram config not found for agent: ${agentId}`);
        return { ok: true };
      }

      // Validar autenticidade do webhook via secret token (task 4.3)
      if (!this.isValidWebhookSignature(headers, config.secretToken)) {
        throw new UnauthorizedException('Invalid Telegram secret token');
      }

      // Parsear update do Telegram
      const parsed = this.telegramConnector.parseIncoming(body);

      // Processar apenas mensagens
      if (parsed.type === 'message' && parsed.message) {
        await this.processMessageForAgent(tenantId, agentId, parsed.message, lang);
      } else if (parsed.type === 'edited_message' && parsed.message) {
        this.logger.debug(`Edited message received for agent: ${agentId}`);
      } else if (parsed.type === 'callback_query' && parsed.callbackQuery) {
        this.logger.debug(`Callback query received for agent: ${agentId}`);
      }

      return { ok: true };
    } catch (error) {
      // Rejeita com 401 sem processar a mensagem (auth do webhook)
      if (error instanceof UnauthorizedException) {
        throw error;
      }
      this.logger.error(
        `Error processing webhook for agent: ${agentId}`,
        error instanceof Error ? error.stack : error,
      );
      return { ok: true };
    }
  }

  /**
   * LEGACY: Recebe webhooks do Telegram (por tenant - mantido para compatibilidade)
   * Endpoint: /webhooks/telegram/:tenantId
   * 
   * @deprecated Use handleAgentWebhook com agentId
   */
  @Post(':tenantId')
  @HttpCode(HttpStatus.OK)
  async handleWebhook(
    @Param('tenantId') tenantId: string,
    @Body() body: any,
    @Headers() headers: Record<string, string>,
  ): Promise<{ ok: boolean }> {
    const lang = await this.detectLanguage(tenantId);

    try {
      this.logger.log(
        `[LEGACY] Received Telegram webhook for tenant: ${tenantId}, update_id: ${body?.update_id}`,
      );

      // Validar tenant existe
      const tenant = await this.validateTenant(tenantId);
      if (!tenant) {
        this.logger.warn(
          `${errorMessages.invalidTenant[lang]} - Tenant: ${tenantId}`,
        );
        return { ok: true };
      }

      // Validar payload
      if (!body || typeof body !== 'object') {
        this.logger.warn(
          `${errorMessages.invalidPayload[lang]} - Tenant: ${tenantId}`,
        );
        return { ok: true };
      }

      // Validar configuração do Telegram existe (legado - por tenant)
      const config = await this.prisma.telegramConnection.findFirst({
        where: { tenantId },
      });

      if (!config) {
        this.logger.warn(
          `${errorMessages.configNotFound[lang]} - Tenant: ${tenantId}`,
        );
        return { ok: true };
      }

      // Validar autenticidade do webhook via secret token (task 4.3)
      if (!this.isValidWebhookSignature(headers, config.secretToken)) {
        throw new UnauthorizedException('Invalid Telegram secret token');
      }

      // Se tem agentId na configuração nova, redireciona para o processamento por agente
      if (config.agentId) {
        this.logger.log(`Routing to agent: ${config.agentId}`);
        const parsed = this.telegramConnector.parseIncoming(body);
        if (parsed.type === 'message' && parsed.message) {
          await this.processMessageForAgent(tenantId, config.agentId, parsed.message, lang);
        }
        return { ok: true };
      }

      // Processamento legado (sem agente específico)
      const parsed = this.telegramConnector.parseIncoming(body);

      if (parsed.type === 'message' && parsed.message) {
        await this.processMessage(tenantId, parsed.message, lang);
      } else if (parsed.type === 'edited_message' && parsed.message) {
        this.logger.debug(
          `Edited message received - Tenant: ${tenantId}, Message ID: ${parsed.message.messageId}`,
        );
      } else if (parsed.type === 'callback_query' && parsed.callbackQuery) {
        this.logger.debug(
          `Callback query received - Tenant: ${tenantId}, Data: ${parsed.callbackQuery.data}`,
        );
      } else {
        this.logger.debug(
          `Ignoring update type: ${parsed.type} - Tenant: ${tenantId}`,
        );
      }

      return { ok: true };
    } catch (error) {
      // Rejeita com 401 sem processar a mensagem (auth do webhook)
      if (error instanceof UnauthorizedException) {
        throw error;
      }
      this.logger.error(
        `${errorMessages.processingError[lang]} - Tenant: ${tenantId}`,
        error instanceof Error ? error.stack : error,
      );
      return { ok: true };
    }
  }

  /**
   * Processa uma mensagem recebida do Telegram
   * 
   * @param tenantId ID do tenant
   * @param message Mensagem extraída
   * @param lang Idioma para logs
   */
  private async processMessage(
    tenantId: string,
    message: any,
    lang: 'pt' | 'en',
  ): Promise<void> {
    try {
      // Validar mensagem tem conteúdo
      if (!message.text && !message.metadata) {
        this.logger.debug(
          `${errorMessages.noMessage[lang]} - Tenant: ${tenantId}`,
        );
        return;
      }

      // Preparar customerNumber (chatId do Telegram)
      const customerNumber = message.chatId.toString();

      // Preparar texto da mensagem
      let text = message.text || '';
      
      // Para mensagens não-texto, usar descrição do tipo
      if (!text && message.type !== 'text') {
        text = this.getMessageTypeDescription(message.type, lang);
      }

      // Log da mensagem recebida
      this.logger.log(
        `Processing message - Tenant: ${tenantId}, Chat: ${customerNumber}, Type: ${message.type}, Sender: ${message.senderUsername || message.senderId}`,
      );

      // Enviar para MessageSyncService
      await this.messageSyncService.handleIncomingMessage({
        tenantId,
        channel: 'TELEGRAM',
        customerNumber,
        text,
        metadata: {
          messageId: message.messageId,
          chatId: message.chatId,
          senderId: message.senderId,
          senderUsername: message.senderUsername,
          senderFirstName: message.senderFirstName,
          senderLastName: message.senderLastName,
          messageType: message.type,
          timestamp: message.timestamp,
          ...message.metadata,
        },
      });

      this.logger.log(
        `Message processed successfully - Tenant: ${tenantId}, Chat: ${customerNumber}`,
      );
    } catch (error) {
      this.logger.error(
        `Error processing message - Tenant: ${tenantId}`,
        error instanceof Error ? error.stack : error,
      );
      // Não propaga erro para manter retorno 200
    }
  }

  /**
   * Processa uma mensagem recebida do Telegram para um agente específico
   * 
   * @param tenantId ID do tenant
   * @param agentId ID do agente
   * @param message Mensagem extraída
   * @param lang Idioma para logs
   */
  private async processMessageForAgent(
    tenantId: string,
    agentId: string,
    message: any,
    lang: 'pt' | 'en',
  ): Promise<void> {
    try {
      if (!message.text && !message.metadata) {
        this.logger.debug(`No message content - Tenant: ${tenantId}, Agent: ${agentId}`);
        return;
      }

      const customerNumber = message.chatId.toString();
      let text = message.text || '';
      
      if (!text && message.type !== 'text') {
        text = this.getMessageTypeDescription(message.type, lang);
      }

      this.logger.log(
        `Processing message for agent ${agentId} - Tenant: ${tenantId}, Chat: ${customerNumber}`,
      );

      await this.messageSyncService.handleIncomingMessage({
        tenantId,
        channel: 'TELEGRAM',
        customerNumber,
        text,
        metadata: {
          agentId,
          messageId: message.messageId,
          chatId: message.chatId,
          senderId: message.senderId,
          senderUsername: message.senderUsername,
          senderFirstName: message.senderFirstName,
          senderLastName: message.senderLastName,
          messageType: message.type,
          timestamp: message.timestamp,
          ...message.metadata,
        },
      });

      this.logger.log(
        `Message processed successfully for agent ${agentId} - Tenant: ${tenantId}`,
      );
    } catch (error) {
      this.logger.error(
        `Error processing message for agent ${agentId} - Tenant: ${tenantId}`,
        error instanceof Error ? error.stack : error,
      );
    }
  }

  /**
   * Valida a autenticidade de um webhook do Telegram via secret token (task 4.3).
   *
   * Se a conexão não tiver `secretToken` configurado (ambiente legado), loga um
   * warning claro e REJEITA a requisição por segurança — nunca aceita silenciosamente.
   *
   * @param headers Headers da requisição
   * @param configuredSecretToken Secret token configurado na conexão
   * @returns True se o secret token recebido é válido
   */
  private isValidWebhookSignature(
    headers: Record<string, string>,
    configuredSecretToken: string | undefined | null,
  ): boolean {
    const receivedToken = headers['x-telegram-bot-api-secret-token'];

    if (!configuredSecretToken) {
      this.logger.warn(
        '[TelegramWebhook] No secret token configured for this connection - rejecting unauthenticated webhook',
      );
      return false;
    }

    return this.telegramConnector.validateSignature(
      configuredSecretToken,
      receivedToken,
    );
  }

  /**
   * Valida se o tenant existe
   * 
   * @param tenantId ID do tenant
   * @returns Tenant ou null
   */
  private async validateTenant(tenantId: string): Promise<any> {
    try {
      const tenant = await this.prisma.tenant.findUnique({
        where: { id: tenantId },
      });
      return tenant;
    } catch (error) {
      this.logger.error(`Error validating tenant: ${tenantId}`, error);
      return null;
    }
  }

  /**
   * Detecta o idioma do tenant a partir da preferência persistida no banco.
   * Faz fallback para 'pt' quando o tenant não existe ou não define idioma.
   *
   * @param tenantId ID do tenant
   * @returns Idioma ('pt' | 'en')
   */
  private async detectLanguage(tenantId: string): Promise<'pt' | 'en'> {
    try {
      const tenant = await this.prisma.tenant.findUnique({
        where: { id: tenantId },
        select: { language: true },
      });
      const lang = tenant?.language;
      if (lang && lang.toLowerCase().startsWith('en')) {
        return 'en';
      }
      return 'pt';
    } catch (error) {
      this.logger.error(`Error detecting language for tenant: ${tenantId}`, error);
      return 'pt';
    }
  }

  /**
   * Retorna descrição traduzida do tipo de mensagem
   * 
   * @param type Tipo da mensagem
   * @param lang Idioma
   * @returns Descrição traduzida
   */
  private getMessageTypeDescription(
    type: string,
    lang: 'pt' | 'en',
  ): string {
    const descriptions: Record<string, { pt: string; en: string }> = {
      photo: {
        pt: '[Foto]',
        en: '[Photo]',
      },
      video: {
        pt: '[Vídeo]',
        en: '[Video]',
      },
      document: {
        pt: '[Documento]',
        en: '[Document]',
      },
      audio: {
        pt: '[Áudio]',
        en: '[Audio]',
      },
      voice: {
        pt: '[Mensagem de voz]',
        en: '[Voice message]',
      },
      sticker: {
        pt: '[Figurinha]',
        en: '[Sticker]',
      },
      location: {
        pt: '[Localização]',
        en: '[Location]',
      },
      contact: {
        pt: '[Contato]',
        en: '[Contact]',
      },
      unknown: {
        pt: '[Mensagem não suportada]',
        en: '[Unsupported message]',
      },
    };

    return descriptions[type]?.[lang] || descriptions.unknown[lang];
  }
}
