import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import type { Conversation, Tenant } from '@prisma/client';
import type { ConversationStatus } from '@prisma/client';

/**
 * Service responsible for resolving or creating conversations in the Inbox.
 *
 * This class centralizes the logic of finding an existing conversation
 * for a given tenant/channel/customerNumber or creating a new one when
 * none exists.
 */
@Injectable()
export class ConversationResolverService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Resolve an existing conversation or create a new one based on
   * tenant/channel/customerNumber.
   */
  async resolveConversation(params: {
    tenantId: string;
    channel: 'telegram' | 'whatsapp' | 'inbox';
    customerNumber: string;
    subject?: string;
  }): Promise<Conversation> {
    const { tenantId, customerNumber, subject, channel } = params;

    // a) Try to find existing conversation that is not CLOSED
    const existing = await this.prisma.conversation.findFirst({
      where: {
        tenantId,
        customerNumber,
        metadata: { path: ['channel'], equals: channel },
        status: {
          not: 'CLOSED' as ConversationStatus,
        },
      },
    });

    if (existing) {
      // Touch lastMessageAt and return updated entity
      const updated = await this.prisma.conversation.update({
        where: { id: existing.id },
        data: {
          lastMessageAt: new Date(),
          metadata: { ...(typeof existing.metadata === 'object' && existing.metadata ? existing.metadata as Record<string, unknown> : {}), channel },
        },
      });

      return updated;
    }

    // b) Create a new conversation when none exists
    const now = new Date();

    const created = await this.prisma.conversation.create({
      data: {
        tenantId,
        customerNumber,
        status: 'OPEN',
        subject: subject ?? null,
        lastMessageAt: now,
        metadata: { channel, source: 'external' },
      },
    });

    // c) Return the newly created conversation
    return created;
  }

  /**
   * Update lastMessageAt for an existing conversation.
   */
  async touch(conversationId: string): Promise<void> {
    await this.prisma.conversation.update({
      where: { id: conversationId },
      data: {
        lastMessageAt: new Date(),
      },
    });
  }
}

/**
 * Factory helper when dependency injection is not available.
 */
export function createConversationResolver(
  prisma: PrismaService,
): ConversationResolverService {
  return new ConversationResolverService(prisma);
}
