import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import type {
  AgentSession,
  ChatAttachment,
  Conversation,
  Message,
  EmailDeliveryStatus,
  SalesIntegrationProvider,
} from '@prisma/client';
import { MessageSender } from '@prisma/client';
import { ConversationResolverService } from './conversation-resolver.service';
import { eventBus } from '../realtime/event-bus';

/**
 * Inbox-oriented message synchronization service.
 *
 * This service is responsible only for persisting conversations,
 * messages and agent sessions. Channel-specific delivery (Telegram,
 * WhatsApp, etc.) is handled elsewhere.
 */
@Injectable()
export class MessageSyncService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly conversationResolver: ConversationResolverService,
  ) {}

  /**
   * Record an incoming message from an external channel.
   */
  async recordIncoming(params: {
    tenantId: string;
    channel: 'telegram' | 'whatsapp' | 'inbox';
    customerNumber: string;
    content: string | null;
    metadata?: any;
    attachments?: Array<{
      filename: string;
      url: string;
      mimeType?: string;
      size?: number;
      metadata?: any;
    }>;
  }): Promise<{ conversation: Conversation; message: Message }> {
    const { tenantId, channel, customerNumber, content, metadata, attachments } =
      params;

    // a) Resolve or create the conversation
    const conversation = await this.conversationResolver.resolveConversation({
      tenantId,
      channel,
      customerNumber,
    });

    const now = new Date();

    // b) Create the message
    const message = await this.prisma.message.create({
      data: {
        conversationId: conversation.id,
        tenantId,
        sender: MessageSender.VISITOR,
        content,
        metadata,
        createdAt: now,
      },
    });

    // c) Create attachments if provided
    if (attachments && attachments.length > 0) {
      const attachmentCreates = attachments.map((att) =>
        this.prisma.chatAttachment.create({
          data: {
            tenantId,
            conversationId: conversation.id,
            messageId: message.id,
            filename: att.filename,
            url: att.url,
            mimeType: att.mimeType,
            size: att.size ?? null,
            metadata: att.metadata ?? null,
          },
        }),
      );

      await Promise.all(attachmentCreates);
    }

    // d) Update conversation.lastMessageAt
    const updatedConversation = await this.prisma.conversation.update({
      where: { id: conversation.id },
      data: {
        lastMessageAt: now,
      },
    });

    // e) Emit realtime event and return conversation and message
    eventBus.emit('message.created', {
      tenantId,
      conversationId: updatedConversation.id,
      messageId: message.id,
      sender: message.sender,
      content: message.content,
      createdAt: message.createdAt,
    });

    return {
      conversation: updatedConversation,
      message,
    };
  }

  /**
   * Record an outgoing message from an agent or system.
   */
  async recordOutgoing(params: {
    tenantId: string;
    conversationId: string;
    sender: 'AGENT' | 'SYSTEM';
    content: string | null;
    metadata?: any;
  }): Promise<Message> {
    const { tenantId, conversationId, sender, content, metadata } = params;
    const now = new Date();

    const message = await this.prisma.message.create({
      data: {
        conversationId,
        tenantId,
        sender: MessageSender[sender],
        content,
        metadata,
        createdAt: now,
      },
    });

    await this.prisma.conversation.update({
      where: { id: conversationId },
      data: {
        lastMessageAt: now,
      },
    });

    // Emit realtime event after lastMessageAt is updated
    eventBus.emit('message.created', {
      tenantId,
      conversationId,
      messageId: message.id,
      sender: message.sender,
      content: message.content,
      createdAt: message.createdAt,
    });

    return message;
  }

  async createOutgoingAttempt(params: {
    tenantId: string;
    conversationId: string;
    senderId: string;
    content: string;
    idempotencyKey: string;
    metadata: Record<string, unknown>;
  }): Promise<{ message: Message; created: boolean }> {
    const where = { tenantId_providerIdempotencyKey: { tenantId: params.tenantId, providerIdempotencyKey: params.idempotencyKey } };
    try {
      const result = await this.prisma.$transaction(async (transaction) => {
        const existing = await transaction.message.findUnique({ where });
        if (existing) {
          if (existing.conversationId !== params.conversationId || existing.content !== params.content) {
            throw new Error('Idempotency key was already used for a different message');
          }
          return { message: existing, created: false };
        }
        const message = await transaction.message.create({
          data: {
            conversationId: params.conversationId,
            tenantId: params.tenantId,
            sender: MessageSender.AGENT,
            senderId: params.senderId,
            content: params.content,
            providerIdempotencyKey: params.idempotencyKey,
            metadata: { ...params.metadata, deliveryStatus: 'SENDING' },
          },
        });
        await transaction.conversation.update({ where: { id: params.conversationId }, data: { lastMessageAt: message.createdAt } });
        return { message, created: true };
      });
      if (!result.created) return result;
      eventBus.emit('message.created', {
        tenantId: params.tenantId,
        conversationId: params.conversationId,
        messageId: result.message.id,
        sender: result.message.sender,
        content: result.message.content,
        createdAt: result.message.createdAt,
      });
      return result;
    } catch (error) {
      if ((error as { code?: string }).code !== 'P2002') throw error;
      const raced = await this.prisma.message.findUnique({ where });
      if (!raced || raced.conversationId !== params.conversationId || raced.content !== params.content) throw error;
      return { message: raced, created: false };
    }
  }

  async updateOutgoingAttempt(params: {
    messageId: string;
    tenantId: string;
    provider: SalesIntegrationProvider;
    deliveryStatus: EmailDeliveryStatus;
    providerMessageId?: string;
    error?: string;
  }): Promise<Message> {
    const current = await this.prisma.message.findFirst({ where: { id: params.messageId, tenantId: params.tenantId } });
    if (!current) throw new Error('Outgoing message attempt not found');
    const currentMetadata = (current.metadata ?? {}) as Record<string, unknown>;
    const updated = await this.prisma.message.update({
      where: { id: params.messageId },
      data: {
        metadata: ({
          ...currentMetadata,
          deliveryStatus: params.deliveryStatus,
          providerMessageId: params.providerMessageId ?? currentMetadata.providerMessageId,
          deliveryError: params.error,
        } as any),
      },
    });

    if (params.providerMessageId) {
      const events = await this.prisma.providerMessageDeliveryEvent.findMany({
        where: { tenantId: params.tenantId, provider: params.provider, providerMessageId: params.providerMessageId },
        orderBy: { occurredAt: 'desc' },
        take: 1,
      });
      const latest = events[0];
      if (latest) {
        return this.applyProviderDeliveryEvent(updated, latest);
      }
    }
    return updated;
  }

  async reconcileProviderDeliveryEvent(params: {
    tenantId: string;
    provider: SalesIntegrationProvider;
    providerMessageId: string;
    deliveryStatus: EmailDeliveryStatus;
    providerStatus: string;
    eventKey: string;
    occurredAt: Date;
    payload?: unknown;
  }): Promise<{ matched: boolean }> {
    const event = await this.prisma.providerMessageDeliveryEvent.upsert({
      where: { eventKey: params.eventKey },
      create: {
        tenantId: params.tenantId,
        provider: params.provider,
        providerMessageId: params.providerMessageId,
        deliveryStatus: params.deliveryStatus,
        providerStatus: params.providerStatus,
        eventKey: params.eventKey,
        occurredAt: params.occurredAt,
        payload: params.payload as any,
      },
      update: {},
    });
    const message = await this.prisma.message.findFirst({
      where: {
        tenantId: params.tenantId,
        sender: MessageSender.AGENT,
        metadata: { path: ['providerMessageId'], equals: params.providerMessageId },
      },
    });
    if (!message) return { matched: false };
    await this.applyProviderDeliveryEvent(message, event);
    return { matched: true };
  }

  private async applyProviderDeliveryEvent(message: Message, event: {
    deliveryStatus: EmailDeliveryStatus;
    providerStatus: string;
    occurredAt: Date;
  }): Promise<Message> {
    const metadata = (message.metadata ?? {}) as Record<string, unknown>;
    const currentAt = typeof metadata.providerStatusAt === 'string' ? new Date(metadata.providerStatusAt) : null;
    if (currentAt && currentAt > event.occurredAt) return message;
    const updated = await this.prisma.message.update({
      where: { id: message.id },
      data: { metadata: { ...metadata, deliveryStatus: event.deliveryStatus, providerStatus: event.providerStatus, providerStatusAt: event.occurredAt.toISOString() } },
    });
    eventBus.emit('message.delivery.updated', { tenantId: message.tenantId, conversationId: message.conversationId, messageId: message.id, eventType: 'message.delivery.updated' });
    return updated;
  }

  /**
   * Register when an agent takes over a conversation.
   */
  async recordAgentTakeover(params: {
    tenantId: string;
    conversationId: string;
    agentId: string;
  }): Promise<void> {
    const { tenantId, conversationId, agentId } = params;

    const now = new Date();

    // Close existing active sessions for this conversation
    await this.prisma.agentSession.updateMany({
      where: {
        tenantId,
        conversationId,
        endedAt: null,
      },
      data: {
        endedAt: now,
      },
    });

    // Create new active session
    await this.prisma.agentSession.create({
      data: {
        tenantId,
        conversationId,
        agentId,
        startedAt: now,
      },
    });
  }

  /**
   * Register when an agent releases a conversation.
   */
  async recordAgentRelease(params: {
    tenantId: string;
    conversationId: string;
    agentId: string;
  }): Promise<void> {
    const { tenantId, conversationId, agentId } = params;

    const now = new Date();

    await this.prisma.agentSession.updateMany({
      where: {
        tenantId,
        conversationId,
        agentId,
        endedAt: null,
      },
      data: {
        endedAt: now,
      },
    });
  }
}

export const createMessageSyncService = (
  prisma: PrismaService,
  resolver: ConversationResolverService,
): MessageSyncService => new MessageSyncService(prisma, resolver);
