import { Injectable, Logger, Optional } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { eventBus } from '../../realtime/event-bus';
import { TRPCError } from '@trpc/server';
import { TelegramConnector } from '../telegram/telegram.connector';
import { WhatsAppConnector } from '../whatsapp/whatsapp.connector';
import { TwilioWhatsAppConnector } from '../twilio-whatsapp/twilio-whatsapp.connector';
import { InstagramConnector } from '../instagram/instagram.connector';
import { CustomerTimelineService } from '../activity/customer-timeline.service';

// Tipos para os modelos do Prisma
type MessageChannel = 'WHATSAPP' | 'TELEGRAM' | 'INSTAGRAM' | 'WEB';
type MessageSender = 'USER' | 'AGENT' | 'SYSTEM' | 'VISITOR';
type ConversationStatus = 'OPEN' | 'PENDING' | 'RESOLVED' | 'CLOSED';

// Interfaces para os parâmetros dos métodos
interface IncomingMessageParams {
  tenantId: string;
  channel: MessageChannel;
  customerNumber: string;
  text: string;
  metadata?: Record<string, any>;
}

interface EnsureConversationParams {
  tenantId: string;
  channel: MessageChannel;
  customerNumber: string;
  subject?: string;
}

interface RegisterMessageParams {
  tenantId: string;
  conversationId: string;
  sender: MessageSender;
  content: string;
  senderId?: string;
  metadata?: Record<string, any>;
}

// Interfaces para os eventos
interface MessageCreatedEvent {
  tenantId: string;
  conversationId: string;
  messageId: string;
  sender: MessageSender;
  content: string;
  channel: MessageChannel;
  customerNumber?: string;
  timestamp: Date;
  metadata?: Record<string, any>;
}

// Mensagens de erro em PT e EN
const errorMessages = {
  tenantRequired: {
    en: 'Tenant ID is required',
    pt: 'ID do tenant é obrigatório',
  },
  channelRequired: {
    en: 'Channel is required',
    pt: 'Canal é obrigatório',
  },
  customerNumberRequired: {
    en: 'Customer number is required',
    pt: 'Número do cliente é obrigatório',
  },
  textRequired: {
    en: 'Message text is required',
    pt: 'Texto da mensagem é obrigatório',
  },
  conversationIdRequired: {
    en: 'Conversation ID is required',
    pt: 'ID da conversa é obrigatório',
  },
  senderRequired: {
    en: 'Sender is required',
    pt: 'Remetente é obrigatório',
  },
  contentRequired: {
    en: 'Content is required',
    pt: 'Conteúdo é obrigatório',
  },
  tenantNotFound: {
    en: 'Tenant not found',
    pt: 'Tenant não encontrado',
  },
  conversationNotFound: {
    en: 'Conversation not found',
    pt: 'Conversa não encontrada',
  },
  messageCreationFailed: {
    en: 'Failed to create message',
    pt: 'Falha ao criar mensagem',
  },
};

@Injectable()
export class MessageSyncService {
  private readonly logger = new Logger(MessageSyncService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly telegramConnector: TelegramConnector,
    private readonly whatsAppConnector: WhatsAppConnector,
    private readonly twilioWhatsAppConnector: TwilioWhatsAppConnector,
    private readonly instagramConnector: InstagramConnector,
    @Optional() private readonly timeline?: CustomerTimelineService,
  ) {}

  async reconcileProviderDeliveryEvent(params: {
    tenantId: string;
    provider: 'META_WHATSAPP' | 'TWILIO_WHATSAPP';
    providerMessageId: string;
    deliveryStatus: 'SENDING' | 'SENT' | 'FAILED' | 'UNKNOWN';
    providerStatus: string;
    eventKey: string;
    occurredAt: Date;
    payload?: unknown;
  }): Promise<{ matched: boolean }> {
    const event = await (this.prisma as any).providerMessageDeliveryEvent.upsert({
      where: { eventKey: params.eventKey },
      create: { ...params, payload: params.payload ?? undefined },
      update: {},
    });
    const message = await (this.prisma as any).message.findFirst({
      where: {
        tenantId: params.tenantId,
        sender: 'AGENT',
        metadata: { path: ['providerMessageId'], equals: params.providerMessageId },
      },
    });
    if (!message) return { matched: false };
    const metadata = (message.metadata ?? {}) as Record<string, unknown>;
    const currentAt = typeof metadata.providerStatusAt === 'string' ? new Date(metadata.providerStatusAt) : null;
    if (currentAt && currentAt > event.occurredAt) return { matched: true };
    await (this.prisma as any).message.update({
      where: { id: message.id },
      data: { metadata: { ...metadata, deliveryStatus: event.deliveryStatus, providerStatus: event.providerStatus, providerStatusAt: event.occurredAt.toISOString() } },
    });
    eventBus.emit('message.delivery.updated', { tenantId: params.tenantId, conversationId: message.conversationId, messageId: message.id, eventType: 'message.delivery.updated' });
    return { matched: true };
  }

  /**
   * Processa uma mensagem recebida de um conector externo
   * @param params Parâmetros da mensagem recebida
   * @returns Objeto com IDs da conversa e mensagem criada
   */
  async handleIncomingMessage(params: IncomingMessageParams): Promise<{ 
    conversationId: string; 
    messageId: string;
  }> {
    // Validação dos parâmetros
    this.validateIncomingMessageParams(params);

    // Normalizar customerNumber baseado no canal
    const normalizedCustomerNumber = this.normalizeCustomerNumber(
      params.customerNumber,
      params.channel,
    );

    // Garantir que a conversa existe
    const conversation = await this.ensureConversation({
      tenantId: params.tenantId,
      channel: params.channel,
      customerNumber: normalizedCustomerNumber,
    });

    if (params.channel === 'WHATSAPP') {
      await this.associateInboundWhatsAppContact({
        tenantId: params.tenantId,
        conversationId: conversation.id,
        customerNumber: normalizedCustomerNumber,
      });
    }

    this.logger.debug(
      `[MessageSyncService] Conversation ${conversation.id} status ${conversation.status} (isNew=${conversation.isNew}) for tenant ${params.tenantId}`,
    );

    // Registrar a mensagem do cliente
    const message = await this.registerMessage({
      tenantId: params.tenantId,
      conversationId: conversation.id,
      sender: 'VISITOR', // Mensagens externas são sempre do visitante
      content: params.text,
      metadata: {
        ...params.metadata,
        channel: params.channel,
        customerNumber: normalizedCustomerNumber,
      },
    });

    if (conversation.controlMode === 'HUMAN') {
      const handoffKey = `conversation-handoff:${conversation.id}`;
      await (this.prisma as any).nextAction.upsert({
        where: { tenantId_sourceKey: { tenantId: params.tenantId, sourceKey: handoffKey } },
        create: { tenantId: params.tenantId, sourceKey: handoffKey, sourceType: 'CONVERSATION_HANDOFF', sourceId: conversation.id, conversationId: conversation.id, title: 'Responder à conversa', description: 'Nova mensagem recebida durante o atendimento humano.', priority: 100, priorityReason: { reason: 'new_message_during_handoff' }, assigneeId: (conversation as any).assigneeId ?? null, dueAt: new Date() },
        update: { status: 'OPEN', dueAt: new Date(), completedAt: null, description: 'Nova mensagem recebida durante o atendimento humano.' },
      });
    }

    // Emitir evento para notificar outros serviços
    this.emitMessageCreatedEvent({
      tenantId: params.tenantId,
      conversationId: conversation.id,
      messageId: message.id,
      sender: 'VISITOR',
      content: params.text,
      channel: params.channel,
      customerNumber: normalizedCustomerNumber,
      timestamp: message.createdAt,
      metadata: params.metadata,
    });

    return {
      conversationId: conversation.id,
      messageId: message.id,
    };
  }

  /**
   * Garante que uma conversa existe para o cliente e canal especificados
   * @param params Parâmetros para encontrar ou criar uma conversa
   * @returns Objeto da conversa
   */
  async ensureConversation(params: EnsureConversationParams): Promise<{
    id: string;
    status: ConversationStatus;
    createdAt: Date;
    isNew: boolean;
    agentId?: string | null;
    controlMode: 'BOT' | 'HUMAN';
    assigneeId?: string | null;
  }> {
    // Validação dos parâmetros
    if (!params.tenantId) {
      throw new TRPCError({
        code: 'BAD_REQUEST',
        message: errorMessages.tenantRequired.en,
      });
    }

    if (!params.channel) {
      throw new TRPCError({
        code: 'BAD_REQUEST',
        message: errorMessages.channelRequired.en,
      });
    }

    if (!params.customerNumber) {
      throw new TRPCError({
        code: 'BAD_REQUEST',
        message: errorMessages.customerNumberRequired.en,
      });
    }

    // Verificar se já existe uma conversa aberta para este cliente e canal
    const existingConversation = await (this.prisma as any).conversation.findFirst({
      where: {
        tenantId: params.tenantId,
        metadata: {
          path: ['channel'],
          equals: params.channel,
        },
        customerNumber: params.customerNumber,
        status: { in: ['OPEN', 'PENDING'] }, // Apenas conversas abertas ou pendentes
      },
      orderBy: { createdAt: 'desc' },
    });

    if (existingConversation) {
      // Legacy pending conversations without an explicit human takeover can return to the bot.
      if (existingConversation.status === 'PENDING' && existingConversation.controlMode !== 'HUMAN') {
        const reopenedConversation = await (this.prisma as any).conversation.update({
          where: { id: existingConversation.id },
          data: { status: 'OPEN', controlMode: 'BOT', assigneeId: null },
        });
        
        return {
          id: reopenedConversation.id,
          status: reopenedConversation.status,
          createdAt: reopenedConversation.createdAt,
          isNew: false,
          agentId: reopenedConversation.agentId,
          controlMode: reopenedConversation.controlMode,
          assigneeId: reopenedConversation.assigneeId,
        };
      }
      
      return {
        id: existingConversation.id,
        status: existingConversation.status,
        createdAt: existingConversation.createdAt,
        isNew: false,
        agentId: existingConversation.agentId,
        controlMode: existingConversation.controlMode,
        assigneeId: existingConversation.assigneeId,
      };
    }

    // Criar uma nova conversa se não existir
    const subject = params.subject || `${params.channel} - ${params.customerNumber}`;
    
    const newConversation = await (this.prisma as any).conversation.create({
      data: {
        tenantId: params.tenantId,
        subject,
        status: 'OPEN', // Novas conversas começam como abertas
        controlMode: 'BOT',
        customerNumber: params.customerNumber,
        metadata: {
          channel: params.channel,
          source: 'external',
        },
      },
    });

    return {
      id: newConversation.id,
      status: newConversation.status,
      createdAt: newConversation.createdAt,
      isNew: true,
      agentId: newConversation.agentId,
      controlMode: newConversation.controlMode,
      assigneeId: newConversation.assigneeId,
    };
  }

  /**
   * Registra uma nova mensagem em uma conversa
   * @param params Parâmetros da mensagem
   * @returns Objeto da mensagem criada
   */
  async registerMessage(params: RegisterMessageParams): Promise<{
    id: string;
    createdAt: Date;
  }> {
    // Validação dos parâmetros
    if (!params.tenantId) {
      throw new TRPCError({
        code: 'BAD_REQUEST',
        message: errorMessages.tenantRequired.en,
      });
    }

    if (!params.conversationId) {
      throw new TRPCError({
        code: 'BAD_REQUEST',
        message: errorMessages.conversationIdRequired.en,
      });
    }

    if (!params.sender) {
      throw new TRPCError({
        code: 'BAD_REQUEST',
        message: errorMessages.senderRequired.en,
      });
    }

    if (!params.content) {
      throw new TRPCError({
        code: 'BAD_REQUEST',
        message: errorMessages.contentRequired.en,
      });
    }

    // Verificar se a conversa existe
    const conversation = await (this.prisma as any).conversation.findUnique({
      where: {
        id: params.conversationId,
        tenantId: params.tenantId,
      },
    });

    if (!conversation) {
      throw new TRPCError({
        code: 'NOT_FOUND',
        message: errorMessages.conversationNotFound.en,
      });
    }

    try {
      // Criar a mensagem
      const message = await (this.prisma as any).message.create({
        data: {
          conversationId: params.conversationId,
          tenantId: params.tenantId,
          sender: params.sender,
          senderId: params.senderId || null,
          content: params.content,
          metadata: params.metadata || {},
        },
      });

      if (this.timeline) await this.timeline.recordMessageEvent({ tenantId: params.tenantId, messageId: message.id, conversationId: params.conversationId, sender: params.sender, senderId: params.senderId, occurredAt: message.createdAt });

      // Atualizar o lastMessageAt da conversa
      await (this.prisma as any).conversation.update({
        where: { id: params.conversationId },
        data: {
          updatedAt: new Date(),
          lastMessageAt: new Date(),
        },
      });

      // Emit realtime event so inbox UI updates without refresh.
      // We derive channel/customerNumber from the conversation.
      try {
        this.emitMessageCreatedEvent({
          tenantId: params.tenantId,
          conversationId: params.conversationId,
          messageId: message.id,
          sender: params.sender,
          content: params.content,
          channel: (conversation.metadata?.channel as MessageChannel) ?? 'WEB',
          customerNumber: conversation.customerNumber ?? '',
          timestamp: message.createdAt,
          metadata: params.metadata,
        });
      } catch (err) {
        this.logger.error('Failed to emit realtime message.created event', err);
      }

      // Se a mensagem é do BOT, enviar via canal apropriado
      if (params.sender === 'AGENT' || params.sender === 'SYSTEM') {
        await this.sendMessageViaChannel({
          tenantId: params.tenantId,
          conversation,
          content: params.content,
          metadata: params.metadata,
        });
      }

      return {
        id: message.id,
        createdAt: message.createdAt,
      };
    } catch (error) {
      throw new TRPCError({
        code: 'INTERNAL_SERVER_ERROR',
        message: errorMessages.messageCreationFailed.en,
        cause: error,
      });
    }
  }

  /**
   * Envia mensagem via WhatsApp
   * @param params Parâmetros para envio
   */
  private async sendViaWhatsApp(params: {
    tenantId: string;
    to: string;
    text: string;
    metadata?: Record<string, any>;
  }): Promise<void> {
    try {
      // Prefer Twilio (WhatsApp Sandbox / production) when configured.
      // If Twilio isn't configured for the tenant yet, fall back to the legacy Meta connector.
      let result:
        | { success: boolean; messageId?: string; messageSid?: string; error?: string }
        | undefined;

      try {
        const twilioSend = await this.twilioWhatsAppConnector.sendMessage(
          {
            tenantId: params.tenantId,
            to: params.to,
            text: params.text,
          },
          'en',
        );

        // If Twilio returns success=false, we still log and do not automatically fallback.
        // Fallback is only for "not configured" cases.
        result = {
          success: twilioSend.success,
          messageSid: twilioSend.messageSid,
          error: twilioSend.error,
        };
      } catch (e: any) {
        const message = typeof e?.message === 'string' ? e.message : '';
        const isNotConfigured =
          e?.code === 'NOT_FOUND' || message.toLowerCase().includes('configuration not found');

        if (isNotConfigured) {
          const metaSend = await this.whatsAppConnector.sendMessage({
            tenantId: params.tenantId,
            to: params.to,
            text: params.text,
          });

          result = {
            success: metaSend.success,
            messageId: metaSend.messageId,
            error: metaSend.error,
          };
        } else {
          throw e;
        }
      }

      if (result.success) {
        this.logger.log(
          `Message sent via WhatsApp - Tenant: ${params.tenantId}, To: ${params.to}, MessageId: ${result.messageSid || result.messageId}`,
        );
      } else {
        this.logger.error(
          `Failed to send message via WhatsApp - Tenant: ${params.tenantId}, To: ${params.to}, Error: ${result.error}`,
        );
      }
    } catch (error) {
      this.logger.error(
        `Error sending message via WhatsApp - Tenant: ${params.tenantId}, To: ${params.to}`,
        error instanceof Error ? error.stack : error,
      );
    }
  }

  /**
   * Valida os parâmetros de uma mensagem recebida
   * @param params Parâmetros a serem validados
   */
  private validateIncomingMessageParams(params: IncomingMessageParams): void {
    if (!params.tenantId) {
      throw new TRPCError({
        code: 'BAD_REQUEST',
        message: errorMessages.tenantRequired.en,
      });
    }

    if (!params.channel) {
      throw new TRPCError({
        code: 'BAD_REQUEST',
        message: errorMessages.channelRequired.en,
      });
    }

    if (!params.customerNumber) {
      throw new TRPCError({
        code: 'BAD_REQUEST',
        message: errorMessages.customerNumberRequired.en,
      });
    }

    if (!params.text) {
      throw new TRPCError({
        code: 'BAD_REQUEST',
        message: errorMessages.textRequired.en,
      });
    }
  }

  /**
   * Normaliza o customerNumber baseado no canal
   * @param customerNumber Número do cliente
   * @param channel Canal de comunicação
   * @returns Número normalizado
   */
  private normalizeCustomerNumber(
    customerNumber: string,
    channel: MessageChannel,
  ): string {
    switch (channel) {
      case 'TELEGRAM':
        // Para Telegram, usar chat.id como está (já vem como string)
        return customerNumber.toString();
      
      case 'WHATSAPP':
        // Para WhatsApp, remover caracteres especiais e manter apenas números
        return customerNumber.replace(/\D/g, '');

      case 'INSTAGRAM':
        // Para Instagram, usar o sender.id (PSID/IGSID) como está
        return customerNumber.toString();
      
      case 'WEB':
        // Para Web, usar como está
        return customerNumber;
      
      default:
        return customerNumber;
    }
  }

  private async associateInboundWhatsAppContact(params: {
    tenantId: string;
    conversationId: string;
    customerNumber: string;
  }): Promise<void> {
    const conversation = await (this.prisma as any).conversation.findUnique({
      where: { id: params.conversationId },
      select: { metadata: true },
    });
    const existingMetadata = conversation?.metadata && typeof conversation.metadata === 'object'
      ? conversation.metadata as Record<string, unknown>
      : {};
    const contacts = await (this.prisma as any).contact.findMany({
      where: { tenantId: params.tenantId, phone: { not: null } },
      select: { id: true, phone: true, leads: { where: { tenantId: params.tenantId }, select: { id: true } } },
    });
    const phoneDigits = params.customerNumber.replace(/\D/g, '');
    const matches = (contacts as Array<{ id: string; phone: string | null; leads: Array<{ id: string }> }>).filter(
      (contact) => contact.phone?.replace(/\D/g, '') === phoneDigits,
    );

    if (matches.length === 1) {
      const contact = matches[0];
      const candidateLeadIds = contact.leads.map(({ id }: { id: string }) => id);
      await (this.prisma as any).conversation.update({
        where: { id: params.conversationId },
        data: {
          contactId: contact.id,
          ...(candidateLeadIds.length === 1 ? { leadId: candidateLeadIds[0] } : {}),
          metadata: {
            ...existingMetadata,
            channel: 'WHATSAPP',
            source: 'external',
            crmAssociationStatus: candidateLeadIds.length > 1 ? 'CONTACT_MATCHED_LEAD_AMBIGUOUS' : 'MATCHED',
            ...(candidateLeadIds.length > 1 ? { candidateLeadIds } : {}),
          },
        },
      });
      return;
    }

    if (matches.length > 1) {
      const candidateLeadIds = [...new Set(matches.flatMap((contact) => contact.leads.map(({ id }: { id: string }) => id)))];
      await (this.prisma as any).conversation.update({
        where: { id: params.conversationId },
        data: {
          metadata: {
            ...existingMetadata,
            channel: 'WHATSAPP',
            source: 'external',
            crmAssociationStatus: 'AMBIGUOUS',
            candidateContactIds: matches.map(({ id }) => id),
            ...(candidateLeadIds.length > 0 ? { candidateLeadIds } : {}),
          },
        },
      });
    }
  }

  /**
   * Envia mensagem via canal apropriado (Telegram, WhatsApp, etc)
   * @param params Parâmetros para envio
   */
  private async sendMessageViaChannel(params: {
    tenantId: string;
    conversation: any;
    content: string;
    metadata?: Record<string, any>;
  }): Promise<void> {
    try {
      const channel = params.conversation.metadata?.channel as MessageChannel;
      const customerNumber = params.conversation.customerNumber;

      if (!channel || !customerNumber) {
        this.logger.warn(
          `Cannot send message - missing channel or customerNumber - Conversation: ${params.conversation.id}`,
        );
        return;
      }

      switch (channel) {
        case 'TELEGRAM':
          await this.sendViaTelegram({
            tenantId: params.tenantId,
            chatId: customerNumber,
            text: params.content,
            metadata: params.metadata,
          });
          break;

        case 'WHATSAPP':
          await this.sendViaWhatsApp({
            tenantId: params.tenantId,
            to: customerNumber,
            text: params.content,
            metadata: params.metadata,
          });
          break;

        case 'INSTAGRAM':
          await this.sendViaInstagram({
            tenantId: params.tenantId,
            recipientId: customerNumber,
            text: params.content,
            metadata: params.metadata,
          });
          break;

        case 'WEB':
          // Para Web, não precisa enviar (já está na interface)
          this.logger.debug(
            `Web channel - no external sending needed - Conversation: ${params.conversation.id}`,
          );
          break;

        default:
          this.logger.warn(
            `Unknown channel: ${channel} - Conversation: ${params.conversation.id}`,
          );
      }
    } catch (error) {
      this.logger.error(
        `Error sending message via channel - Conversation: ${params.conversation.id}`,
        error instanceof Error ? error.stack : error,
      );
      // Não propaga erro para não bloquear o fluxo
    }
  }

  /**
   * Envia mensagem via Instagram Direct (Meta Graph API v18+)
   * @param params Parâmetros para envio
   */
  private async sendViaInstagram(params: {
    tenantId: string;
    recipientId: string;
    text: string;
    metadata?: Record<string, any>;
  }): Promise<void> {
    try {
      const result = await this.instagramConnector.sendMessage({
        tenantId: params.tenantId,
        recipientId: params.recipientId,
        text: params.text,
        mediaUrl: params.metadata?.mediaUrl,
        mediaType: params.metadata?.mediaType,
      });

      if (!result.success) {
        this.logger.error(
          `Failed to send Instagram message to ${params.recipientId}: ${result.error}`,
        );
      }
    } catch (error) {
      this.logger.error(
        `Error calling Instagram connector for ${params.recipientId}`,
        error instanceof Error ? error.stack : error,
      );
    }
  }

  /**
   * Envia mensagem via Telegram
   * @param params Parâmetros para envio
   */
  private async sendViaTelegram(params: {
    tenantId: string;
    chatId: string;
    text: string;
    metadata?: Record<string, any>;
  }): Promise<void> {
    try {
      const result = await this.telegramConnector.sendMessage({
        tenantId: params.tenantId,
        chatId: params.chatId,
        text: params.text,
        parseMode: 'Markdown',
      });

      if (result.success) {
        this.logger.log(
          `Message sent via Telegram - Tenant: ${params.tenantId}, Chat: ${params.chatId}, MessageId: ${result.messageId}`,
        );
      } else {
        this.logger.error(
          `Failed to send message via Telegram - Tenant: ${params.tenantId}, Chat: ${params.chatId}, Error: ${result.error}`,
        );
      }
    } catch (error) {
      this.logger.error(
        `Error sending message via Telegram - Tenant: ${params.tenantId}, Chat: ${params.chatId}`,
        error instanceof Error ? error.stack : error,
      );
    }
  }

  /**
   * Emite um evento quando uma mensagem é criada
   * Este é um placeholder que deve ser implementado com um sistema de eventos real
   * @param event Dados do evento
   */
  private emitMessageCreatedEvent(event: MessageCreatedEvent): void {
    // Emite evento interno para o EventBus usado pelo SSE da Inbox.
    this.logger.debug('[MessageSyncService] Message created event:', event);

    try {
      eventBus.emit('message.created', {
        eventType: 'message.created',
        tenantId: event.tenantId,
        conversationId: event.conversationId,
        messageId: event.messageId,
        sender: event.sender,
        content: event.content,
        createdAt: event.timestamp,
        channel: event.channel,
        customerNumber: event.customerNumber,
        metadata: event.metadata,
      });
    } catch (err) {
      // Não derruba o fluxo principal se o EventBus falhar
      this.logger.error('Failed to emit message.created event to EventBus', err);
    }
  }
}
